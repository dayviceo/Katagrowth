/**
 * crm/service - cupons + CRM leve (0027).
 * Manager: cliente de sessão (RLS isola o tenant).
 * Checkout: service_role — anon nunca lê a tabela de cupons;
 * preview e reserva passam pelo servidor.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/supabase/paginate";
import {
  checkCoupon,
  customerKey,
  normalizeCouponCode,
  DEFAULT_WHATSAPP_TEMPLATE,
  type Coupon,
  type CouponCheck,
  type CrmOrder,
} from "./calc";

export interface CouponWithUsage extends Coupon {
  uses: number;
}

export async function listCoupons(
  client: SupabaseClient,
  tenantId: string,
): Promise<CouponWithUsage[]> {
  const { data, error } = await client
    .from("coupons")
    .select("*")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Falha ao listar cupons: ${error.message}`);
  const coupons = (data ?? []) as Coupon[];
  if (coupons.length === 0) return [];
  const { data: redemptions, error: redError } = await client
    .from("coupon_redemptions")
    .select("coupon_id, status")
    .eq("tenant_id", tenantId)
    .in("coupon_id", coupons.map((c) => c.id));
  if (redError) throw new Error(`Falha ao contar usos de cupom: ${redError.message}`);
  const uses = new Map<string, number>();
  for (const r of (redemptions ?? []) as { coupon_id: string; status: string }[]) {
    if (r.status === "redeemed") uses.set(r.coupon_id, (uses.get(r.coupon_id) ?? 0) + 1);
  }
  return coupons.map((c) => ({ ...c, uses: uses.get(c.id) ?? 0 }));
}

export interface CouponInput {
  code: string;
  description: string | null;
  kind: "percent" | "fixed";
  percentOff: number | null;
  amountCents: number | null;
  minSubtotalCents: number;
  startsAt: string | null;
  endsAt: string | null;
  maxUses: number | null;
  maxUsesPerCustomer: number | null;
  isActive: boolean;
}

function couponRow(tenantId: string, input: CouponInput) {
  return {
    tenant_id: tenantId,
    code: normalizeCouponCode(input.code),
    description: input.description,
    kind: input.kind,
    percent_off: input.kind === "percent" ? input.percentOff : null,
    amount_cents: input.kind === "fixed" ? input.amountCents : null,
    min_subtotal_cents: input.minSubtotalCents,
    starts_at: input.startsAt,
    ends_at: input.endsAt,
    max_uses: input.maxUses,
    max_uses_per_customer: input.maxUsesPerCustomer,
    is_active: input.isActive,
  };
}

export async function createCoupon(
  client: SupabaseClient,
  tenantId: string,
  input: CouponInput,
): Promise<void> {
  const { error } = await client.from("coupons").insert(couponRow(tenantId, input));
  if (error) {
    if (error.code === "23505") throw new Error("Já existe um cupom com esse código neste restaurante.");
    throw new Error(`Falha ao criar cupom: ${error.message}`);
  }
}

export async function updateCoupon(
  client: SupabaseClient,
  tenantId: string,
  couponId: string,
  input: CouponInput,
): Promise<void> {
  const { data, error } = await client
    .from("coupons")
    .update(couponRow(tenantId, input))
    .eq("id", couponId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) {
    if (error.code === "23505") throw new Error("Já existe um cupom com esse código neste restaurante.");
    throw new Error(`Falha ao salvar cupom: ${error.message}`);
  }
  if (!data) throw new Error("Cupom não encontrado neste restaurante.");
}

export async function deleteCoupon(
  client: SupabaseClient,
  tenantId: string,
  couponId: string,
): Promise<void> {
  // Exclusão lógica: pedidos antigos mantêm o snapshot do código.
  const { data, error } = await client
    .from("coupons")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("id", couponId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`Falha ao excluir cupom: ${error.message}`);
  if (!data) throw new Error("Cupom não encontrado neste restaurante.");
}

/* ---------------- checkout (service_role) ---------------- */

export interface CouponPreview extends CouponCheck {
  code: string;
}

/**
 * Preview no checkout: valida sem reservar. A contagem é do
 * momento; quem decide de verdade é claim_coupon() ao fechar.
 */
export async function previewCoupon(
  service: SupabaseClient,
  tenantSlug: string,
  code: string,
  subtotalCents: number,
  customerName: string | null,
  customerPhone: string | null,
): Promise<CouponPreview> {
  const normalized = normalizeCouponCode(code);
  const fail = (error: string): CouponPreview => ({ ok: false, discountCents: 0, error, code: normalized });
  const { data: tenant } = await service
    .from("tenants")
    .select("id, status, deleted_at")
    .eq("slug", tenantSlug)
    .limit(1)
    .maybeSingle();
  if (!tenant || tenant.status !== "active" || tenant.deleted_at) {
    return fail("Restaurante não encontrado ou não está aceitando pedidos.");
  }
  const { data: coupon, error } = await service
    .from("coupons")
    .select("*")
    .eq("tenant_id", tenant.id)
    .eq("code", normalized)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Falha ao validar cupom: ${error.message}`);
  if (!coupon) return fail("Cupom inválido ou inativo. Confira o código.");
  const key = customerKey(customerName, customerPhone);
  const { data: redemptions, error: redError } = await service
    .from("coupon_redemptions")
    .select("customer_key, status, created_at")
    .eq("coupon_id", (coupon as Coupon).id);
  if (redError) throw new Error(`Falha ao validar cupom: ${redError.message}`);
  const alive = ((redemptions ?? []) as { customer_key: string; status: string; created_at: string }[]).filter(
    (r) => r.status === "redeemed" || Date.parse(r.created_at) > Date.now() - 15 * 60_000,
  );
  const check = checkCoupon(coupon as Coupon, {
    subtotalCents,
    customerKey: key,
    uses: alive.length,
    customerUses: key ? alive.filter((r) => r.customer_key === key).length : 0,
  });
  return { ...check, code: normalized };
}

export interface CouponClaim {
  redemptionId: string;
  couponId: string;
  code: string;
  discountCents: number;
}

/**
 * Reserva transacional via RPC claim_coupon (trava a linha do
 * cupom). Erro de regra volta como mensagem pt-BR; falha de infra
 * lança — pedido com cupom nunca fecha sem desconto nem com
 * desconto não reservado.
 */
export async function claimCoupon(
  service: SupabaseClient,
  tenantId: string,
  code: string,
  key: string | null,
  subtotalCents: number,
): Promise<{ claim: CouponClaim } | { error: string }> {
  const { data, error } = await service.rpc("claim_coupon", {
    p_tenant_id: tenantId,
    p_code: normalizeCouponCode(code),
    p_customer_key: key ?? "",
    p_subtotal_cents: subtotalCents,
  });
  if (error) throw new Error(`Falha ao reservar cupom: ${error.message}`);
  const result = data as {
    ok: boolean;
    error?: string;
    redemption_id?: string;
    coupon_id?: string;
    code?: string;
    discount_cents?: number;
  };
  if (!result?.ok) return { error: result?.error ?? "Cupom inválido ou inativo. Confira o código." };
  return {
    claim: {
      redemptionId: result.redemption_id as string,
      couponId: result.coupon_id as string,
      code: result.code as string,
      discountCents: result.discount_cents as number,
    },
  };
}

/** Liga a reserva ao pedido criado (uso confirmado). */
export async function attachCouponClaim(
  service: SupabaseClient,
  redemptionId: string,
  orderId: string,
): Promise<void> {
  const { error } = await service
    .from("coupon_redemptions")
    .update({ order_id: orderId, status: "redeemed", redeemed_at: new Date().toISOString() })
    .eq("id", redemptionId)
    .eq("status", "claimed");
  if (error) throw new Error(`Falha ao confirmar uso do cupom: ${error.message}`);
}

/** Solta a reserva (pedido não fechou) — uso volta a ficar livre. */
export async function releaseCouponClaim(
  service: SupabaseClient,
  redemptionId: string,
): Promise<void> {
  await service
    .from("coupon_redemptions")
    .delete()
    .eq("id", redemptionId)
    .eq("status", "claimed");
}

/** Pedido cancelado devolve o uso do cupom. Best-effort. */
export async function releaseCouponForOrder(
  client: SupabaseClient,
  tenantId: string,
  orderId: string,
): Promise<void> {
  try {
    await client
      .from("coupon_redemptions")
      .delete()
      .eq("tenant_id", tenantId)
      .eq("order_id", orderId);
  } catch {
    /* cancelamento já gravado nunca cai por causa do cupom */
  }
}

/* ---------------- CRM (Manager, sessão) ---------------- */

export interface CrmSettings {
  goneDays: number;
  whatsappTemplate: string;
}

export async function getCrmSettings(
  client: SupabaseClient,
  tenantId: string,
): Promise<CrmSettings> {
  const { data, error } = await client
    .from("crm_settings")
    .select("gone_days, whatsapp_template")
    .eq("tenant_id", tenantId)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Falha ao carregar configurações do CRM: ${error.message}`);
  return {
    goneDays: (data as { gone_days?: number } | null)?.gone_days ?? 30,
    whatsappTemplate:
      (data as { whatsapp_template?: string } | null)?.whatsapp_template ?? DEFAULT_WHATSAPP_TEMPLATE,
  };
}

export async function saveCrmSettings(
  client: SupabaseClient,
  tenantId: string,
  settings: CrmSettings,
): Promise<void> {
  const { error } = await client.from("crm_settings").upsert(
    {
      tenant_id: tenantId,
      gone_days: settings.goneDays,
      whatsapp_template: settings.whatsappTemplate,
    },
    { onConflict: "tenant_id" },
  );
  if (error) throw new Error(`Falha ao salvar configurações do CRM: ${error.message}`);
}

/** Pedidos p/ CRM: leitura exaustiva, só colunas de cliente/total. */
export async function listCrmOrders(
  client: SupabaseClient,
  tenantId: string,
): Promise<CrmOrder[]> {
  return fetchAllPages<CrmOrder>((from, to) =>
    client
      .from("orders")
      .select("id, customer_name, customer_contact, status, total_cents, created_at")
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  ).catch((e: Error) => {
    throw new Error(`Falha ao listar clientes: ${e.message}`);
  });
}
