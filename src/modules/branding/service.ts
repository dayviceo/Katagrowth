/**
 * branding - servico de dominio (Fase 3: templates e dominios, leitura).
 * Somente leitura: nenhuma ativacao de dominio ou mudanca no Cloudflare
 * acontece nesta fase.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Template, TenantBranding } from "@/modules/branding/types";
import type { TenantDomain } from "@/modules/tenancy/types";

export async function listTemplates(client: SupabaseClient): Promise<Template[]> {
  const { data, error } = await client
    .from("templates")
    .select("id, slug, name, base_config, is_active")
    .order("slug", { ascending: true });
  if (error) throw new Error(`Falha ao listar templates: ${error.message}`);
  return (data ?? []) as Template[];
}

export async function listAllTenantDomains(client: SupabaseClient): Promise<TenantDomain[]> {
  const { data, error } = await client
    .from("tenant_domains")
    .select("id, tenant_id, domain, type, verified_at, created_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Falha ao listar dominios: ${error.message}`);
  return (data ?? []) as TenantDomain[];
}

export async function getTenantBranding(client: SupabaseClient, tenantId: string): Promise<TenantBranding | null> {
  const { data, error } = await client
    .from("tenant_branding")
    .select("id, tenant_id, template_id, logo_path, banner_path, primary_color, secondary_color, typography")
    .eq("tenant_id", tenantId)
    .single();
  if (error) {
    if (error.code === "PGRST116") return null;
    throw new Error(`Falha ao buscar identidade: ${error.message}`);
  }
  return data as TenantBranding;
}
