/**
 * branding - servico de dominio (Fase 3: templates e dominios, leitura).
 * Somente leitura: nenhuma ativacao de dominio ou mudanca no Cloudflare
 * acontece nesta fase.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Template, TenantBranding, TenantSettings } from "@/modules/branding/types";
import {
  pickPreviewProduct,
  type PreviewCategoryRow,
  type PreviewImageRow,
  type PreviewProductRow,
  type TemplatePreviewProduct,
} from "@/modules/branding/preview";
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

/**
 * Salva a identidade visual (upsert por tenant_id, coluna unique em
 * 0004, Fase 6). Escrita com o cliente de sessao do manager: a policy
 * tenant_branding_tenant_access (0008) permite INSERT/UPDATE quando o
 * tenant_id esta em user_tenant_ids() — o tenant_id vem do vinculo do
 * membro, nunca do formulario. A validacao (template existente/ativo,
 * cores #rrggbb, tipografia fechada, portao de plano) acontece na
 * server action antes de chegar aqui.
 */
export async function upsertTenantBranding(
  client: SupabaseClient,
  input: {
    tenant_id: string;
    template_id: string | null;
    logo_path: string | null;
    banner_path: string | null;
    primary_color: string | null;
    secondary_color: string | null;
    typography: string;
  },
): Promise<TenantBranding> {
  const { data, error } = await client
    .from("tenant_branding")
    .upsert(
      {
        tenant_id: input.tenant_id,
        template_id: input.template_id,
        logo_path: input.logo_path,
        banner_path: input.banner_path,
        primary_color: input.primary_color,
        secondary_color: input.secondary_color,
        typography: input.typography,
      },
      { onConflict: "tenant_id" },
    )
    .select("id, tenant_id, template_id, logo_path, banner_path, primary_color, secondary_color, typography")
    .single();
  if (error) throw new Error(`Falha ao salvar identidade: ${error.message}`);
  return data as TenantBranding;
}

/**
 * Produto real do tenant para a prévia dos templates na Identidade
 * (Sprint 3): lê produtos/categorias/imagens aprovadas do PRÓPRIO
 * tenant com o cliente de sessão (RLS reforça o isolamento) e escolhe
 * um item representativo via pickPreviewProduct. Sem produto
 * cadastrado devolve null — a prévia nunca inventa item nem foto.
 * `imageUrl` resolve o storage_path (a página passa publicImageUrl).
 */
export async function getTemplatePreviewProduct(
  client: SupabaseClient,
  tenantId: string,
  imageUrl: (storagePath: string) => string | null,
): Promise<TemplatePreviewProduct | null> {
  const [productsRes, categoriesRes, imagesRes] = await Promise.all([
    client
      .from("products")
      .select("id, category_id, name, description, price_cents, is_available, is_featured, sort_order")
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true })
      .limit(100),
    client
      .from("categories")
      .select("id, name")
      .eq("tenant_id", tenantId)
      .is("deleted_at", null),
    client
      .from("product_images")
      .select("product_id, storage_path, sort_order")
      .eq("tenant_id", tenantId)
      .eq("approved", true)
      .is("deleted_at", null)
      .order("sort_order", { ascending: true }),
  ]);
  for (const [label, res] of [
    ["produtos", productsRes],
    ["categorias", categoriesRes],
    ["imagens", imagesRes],
  ] as const) {
    if (res.error) throw new Error(`Falha ao buscar ${label} para a prévia: ${res.error.message}`);
  }
  return pickPreviewProduct(
    (productsRes.data ?? []) as PreviewProductRow[],
    (categoriesRes.data ?? []) as PreviewCategoryRow[],
    (imagesRes.data ?? []) as PreviewImageRow[],
    imageUrl,
  );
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
