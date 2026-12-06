/**
 * branding - servico de dominio (Fase 3: templates e dominios, leitura).
 * Somente leitura: nenhuma ativacao de dominio ou mudanca no Cloudflare
 * acontece nesta fase.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Template, TenantBranding, TenantSettings } from "@/modules/branding/types";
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

/* ---------------- configuracoes do restaurante (Fase 4) ---------------- */

export async function getTenantSettings(client: SupabaseClient, tenantId: string): Promise<TenantSettings | null> {
  const { data, error } = await client
    .from("tenant_settings")
    .select("id, tenant_id, opening_hours, external_links, contacts, menu_options, created_at, updated_at")
    .eq("tenant_id", tenantId)
    .single();
  if (error) {
    if (error.code === "PGRST116") return null;
    throw new Error(`Falha ao buscar configuracoes: ${error.message}`);
  }
  return data as TenantSettings;
}

/**
 * Salva as configuracoes (upsert por tenant_id, coluna unique em 0004).
 * menu_options nao e editado no Manager nesta fase: o valor existente e
 * preservado quando a acao nao o envia.
 */
export async function upsertTenantSettings(
  client: SupabaseClient,
  input: {
    tenant_id: string;
    opening_hours: Record<string, { open: string; close: string }>;
    external_links: Record<string, unknown>;
    contacts: Record<string, unknown>;
    menu_options?: Record<string, unknown>;
  },
): Promise<TenantSettings> {
  const existing = await getTenantSettings(client, input.tenant_id);
  const { data, error } = await client
    .from("tenant_settings")
    .upsert(
      {
        tenant_id: input.tenant_id,
        opening_hours: input.opening_hours,
        external_links: input.external_links,
        contacts: input.contacts,
        menu_options: input.menu_options ?? existing?.menu_options ?? {},
      },
      { onConflict: "tenant_id" },
    )
    .select("id, tenant_id, opening_hours, external_links, contacts, menu_options, created_at, updated_at")
    .single();
  if (error) throw new Error(`Falha ao salvar configuracoes: ${error.message}`);
  return data as TenantSettings;
}
