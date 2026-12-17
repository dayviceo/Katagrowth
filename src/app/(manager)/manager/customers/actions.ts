"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formCheckbox, formText, parsePriceBRL, requireCatalogWriter } from "@/lib/manager/forms";
import { couponSchema, crmSettingsSchema } from "@/modules/crm/schemas";
import {
  createCoupon,
  deleteCoupon,
  saveCrmSettings,
  updateCoupon,
  type CouponInput,
} from "@/modules/crm/service";

const PAGE = "/manager/customers";

/** datetime-local (sem fuso) -> ISO assumindo America/Sao_Paulo (-03). */
function formDateTime(formData: FormData, name: string): string | null {
  const raw = formText(formData, name);
  if (!raw) return null;
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? `${raw}:00-03:00` : raw;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "invalid" : date.toISOString();
}

function formOptionalInt(formData: FormData, name: string): number | null {
  const raw = formText(formData, name);
  if (!raw) return null;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : -1;
}

function parseCouponForm(formData: FormData): CouponInput | null {
  const kind = formText(formData, "kind") === "fixed" ? "fixed" : "percent";
  const parsed = couponSchema.safeParse({
    code: formText(formData, "code"),
    description: formText(formData, "description") || null,
    kind,
    percentOff: kind === "percent" ? formOptionalInt(formData, "percent_off") : null,
    amountCents: kind === "fixed" ? parsePriceBRL(formData.get("amount")) : null,
    minSubtotalCents: parsePriceBRL(formData.get("min_subtotal")) ?? 0,
    startsAt: formDateTime(formData, "starts_at"),
    endsAt: formDateTime(formData, "ends_at"),
    maxUses: formOptionalInt(formData, "max_uses"),
    maxUsesPerCustomer: formOptionalInt(formData, "max_uses_per_customer"),
    isActive: formCheckbox(formData, "is_active"),
  });
  return parsed.success ? parsed.data : null;
}

/** Cria ou edita cupom (id oculto = edição). Dono/gerente. */
export async function saveCouponAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const input = parseCouponForm(formData);
  if (!input) redirect(`${PAGE}?error=coupon-invalid`);
  const couponId = formText(formData, "coupon_id");
  try {
    if (couponId) await updateCoupon(client, manager.tenantId, couponId, input);
    else await createCoupon(client, manager.tenantId, input);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: couponId ? "coupon.update" : "coupon.create",
      entity: "coupons",
      entityId: couponId || manager.tenantId,
      after: { code: input.code, kind: input.kind, is_active: input.isActive },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    redirect(`${PAGE}?error=${message.includes("Já existe") ? "coupon-duplicate" : "coupon-save"}`);
  }
  revalidatePath(PAGE);
  redirect(`${PAGE}?saved=coupon`);
}

export async function deleteCouponAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const couponId = formText(formData, "coupon_id");
  if (!couponId) redirect(`${PAGE}?error=coupon-save`);
  try {
    await deleteCoupon(client, manager.tenantId, couponId);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "coupon.delete",
      entity: "coupons",
      entityId: couponId,
      after: {},
    });
  } catch {
    redirect(`${PAGE}?error=coupon-save`);
  }
  revalidatePath(PAGE);
  redirect(`${PAGE}?saved=coupon-deleted`);
}

/** Limiar "sumido" + modelo de mensagem WhatsApp do CRM. */
export async function saveCrmSettingsAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const parsed = crmSettingsSchema.safeParse({
    goneDays: formOptionalInt(formData, "gone_days") ?? -1,
    whatsappTemplate: formText(formData, "whatsapp_template"),
  });
  if (!parsed.success) redirect(`${PAGE}?error=crm-invalid`);
  try {
    await saveCrmSettings(client, manager.tenantId, parsed.data);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "crm.settings_update",
      entity: "crm_settings",
      entityId: manager.tenantId,
      after: { gone_days: parsed.data.goneDays },
    });
  } catch {
    redirect(`${PAGE}?error=crm-save`);
  }
  revalidatePath(PAGE);
  redirect(`${PAGE}?saved=crm`);
}
