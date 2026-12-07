/**
 * Limites de plano como DADOS (tabela plans.limits), nunca hard-coded na UI.
 * Valores abaixo sao os LIMITES PROPOSTOS da Fase 2 (D2: precos decididos,
 * limites numericos propostos para validar) - nao sao fatos de negocio.
 */
export interface PlanLimits {
  max_products: number;
  max_images: number;
  max_categories: number;
  max_tables: number;
  max_addon_groups: number;
  max_members: number;
  max_custom_domains: number;
  features: { orders: boolean; statistics: boolean; all_templates: boolean; priority_support: boolean };
}
export const PROPOSED_LIMITS: Record<"start" | "grow" | "pro", PlanLimits> = {
  start: { max_products: 30, max_images: 60, max_categories: 10, max_tables: 0, max_addon_groups: 10, max_members: 1, max_custom_domains: 0, features: { orders: false, statistics: false, all_templates: false, priority_support: false } },
  grow: { max_products: 100, max_images: 200, max_categories: 25, max_tables: 20, max_addon_groups: 20, max_members: 3, max_custom_domains: 1, features: { orders: false, statistics: true, all_templates: true, priority_support: false } },
  pro: { max_products: 500, max_images: 1000, max_categories: 100, max_tables: 100, max_addon_groups: 100, max_members: 10, max_custom_domains: 3, features: { orders: true, statistics: true, all_templates: true, priority_support: true } },
};

export function isWithinLimit(current: number, max: number): boolean {
  return current < max;
}

/**
 * Portao de template por plano (Fase 6, D2: limites PROPOSTOS).
 * O template base (minimal) e permitido em qualquer plano; os demais
 * exigem `features.all_templates` (Grow/Pro). O Manager e o backend
 * usam a MESMA funcao: a pagina desabilita o que o plano nao permite
 * e a server action rejeita a escolha mesmo assim.
 */
export function templateAllowedByPlan(limits: PlanLimits, slug: string): boolean {
  if (slug === "minimal") return true;
  return limits.features.all_templates === true;
}
