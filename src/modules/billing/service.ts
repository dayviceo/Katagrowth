/**
 * billing - servico de dominio (Fase 3: contratos e assinaturas, leitura).
 * Somente leitura: nenhum pagamento e confirmado ou cobrado aqui. Pagamento
 * so existe apos webhook Asaas validado no backend (Fase 8, regra 17).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BillingEvent, Plan, Subscription } from "@/modules/billing/types";

/**
 * MRR contratado: soma do preco dos planos das assinaturas ATIVAS.
 * E receita contratada, NAO caixa recebido: nao ha cobranca nem
 * recebimento registrado nesta fase.
 */
export function computeContractedMrr(
  subscriptions: Pick<Subscription, "status" | "plan_id">[],
  plans: Pick<Plan, "id" | "price_cents">[],
): number {
  const priceByPlan = new Map(plans.map((p) => [p.id, p.price_cents]));
  return subscriptions
    .filter((s) => s.status === "ACTIVE")
    .reduce((sum, s) => sum + (priceByPlan.get(s.plan_id) ?? 0), 0);
}

export async function listPlans(client: SupabaseClient): Promise<Plan[]> {
  const { data, error } = await client
    .from("plans")
    .select("id, slug, name, price_cents")
    .eq("is_active", true)
    .order("price_cents", { ascending: true });
  if (error) throw new Error(`Falha ao listar planos: ${error.message}`);
  return (data ?? []) as Plan[];
}

export async function listSubscriptions(client: SupabaseClient): Promise<Subscription[]> {
  const { data, error } = await client
    .from("subscriptions")
    .select("id, tenant_id, plan_id, status, starts_at, next_billing_at, external_id, created_at, plans(name)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Falha ao listar assinaturas: ${error.message}`);
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: row.id as string,
    tenant_id: row.tenant_id as string,
    plan_id: row.plan_id as string,
    status: row.status as Subscription["status"],
    starts_at: row.starts_at as string | null,
    next_billing_at: row.next_billing_at as string | null,
    external_id: row.external_id as string | null,
    created_at: row.created_at as string,
    plan_name: (row.plans as { name?: string } | null)?.name ?? null,
  }));
}

export async function getSubscription(client: SupabaseClient, id: string): Promise<Subscription | null> {
  const { data, error } = await client
    .from("subscriptions")
    .select("id, tenant_id, plan_id, status, starts_at, next_billing_at, external_id, created_at, plans(name)")
    .eq("id", id)
    .is("deleted_at", null)
    .single();
  if (error) {
    if (error.code === "PGRST116") return null;
    throw new Error(`Falha ao buscar assinatura: ${error.message}`);
  }
  const row = data as Record<string, unknown>;
  return {
    id: row.id as string,
    tenant_id: row.tenant_id as string,
    plan_id: row.plan_id as string,
    status: row.status as Subscription["status"],
    starts_at: row.starts_at as string | null,
    next_billing_at: row.next_billing_at as string | null,
    external_id: row.external_id as string | null,
    created_at: row.created_at as string,
    plan_name: (row.plans as { name?: string } | null)?.name ?? null,
  };
}

/** Historico de eventos de billing da assinatura (somente leitura). */
export async function listBillingEvents(client: SupabaseClient, subscriptionId: string): Promise<BillingEvent[]> {
  const { data, error } = await client
    .from("billing_events")
    .select("id, subscription_id, tenant_id, provider, external_event_id, processed_at, created_at")
    .eq("subscription_id", subscriptionId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Falha ao listar eventos de billing: ${error.message}`);
  return (data ?? []) as BillingEvent[];
}
