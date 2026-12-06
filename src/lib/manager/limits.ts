/**
 * FOOD MANAGER - limites de plano (Fase 4).
 * Os limites sao DADOS (plans.limits, D2: valores propostos, nao decisao
 * de negocio). Leitura via cliente de sessao do manager (RLS: plans_read
 * para autenticado). Quando o tenant nao tem plano associado
 * (current_plan_id nulo), usa os limites PROPOSTOS do Food Start e
 * sinaliza a origem, para o Manager nunca ficar travado sem plano e
 * nunca inventar que o tenant tem um plano que nao tem.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROPOSED_LIMITS, type PlanLimits } from "@/lib/plans/limits";
import type { Tenant } from "@/modules/tenancy/types";

export interface TenantPlanLimits {
  limits: PlanLimits;
  planName: string | null;
  planSlug: string | null;
  /** "plan" = lido de plans.limits; "fallback-start" = tenant sem plano. */
  source: "plan" | "fallback-start";
}

const planLimitsSchemaShape = (v: unknown): PlanLimits | null => {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const num = (k: string) => (typeof o[k] === "number" ? (o[k] as number) : null);
  if (
    num("max_products") === null ||
    num("max_images") === null ||
    num("max_categories") === null ||
    num("max_tables") === null ||
    num("max_addon_groups") === null ||
    num("max_members") === null ||
    num("max_custom_domains") === null
  ) {
    return null;
  }
  return v as PlanLimits;
};

export async function getTenantPlanLimits(
  client: SupabaseClient,
  tenant: Tenant,
): Promise<TenantPlanLimits> {
  if (tenant.current_plan_id) {
    const { data: plan } = await client
      .from("plans")
      .select("slug, name, limits")
      .eq("id", tenant.current_plan_id)
      .single();
    const limits = plan ? planLimitsSchemaShape(plan.limits) : null;
    if (limits) {
      return {
        limits,
        planName: (plan as { name?: string }).name ?? null,
        planSlug: (plan as { slug?: string }).slug ?? null,
        source: "plan",
      };
    }
  }
  return {
    limits: PROPOSED_LIMITS.start,
    planName: null,
    planSlug: null,
    source: "fallback-start",
  };
}

/** Contagem de registros ativos do tenant numa tabela (RLS ja filtra). */
export async function countTenantRows(
  client: SupabaseClient,
  table: string,
  tenantId: string,
): Promise<number> {
  const { count, error } = await client
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao contar ${table}: ${error.message}`);
  return count ?? 0;
}

/** Mensagem de limite atingido, com caminho de upgrade (sem botao morto). */
export function limitReachedMessage(what: string, max: number, planName: string | null): string {
  const plan = planName ? ` do plano ${planName}` : " do plano atual";
  return `Limite de ${what}${plan} atingido (${max}). Fale com o operador da plataforma (DAYVI MASTER) para subir de plano — nenhum item foi criado.`;
}
