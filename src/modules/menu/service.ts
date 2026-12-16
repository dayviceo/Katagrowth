/**
 * menu - servico do FOOD MENU (Fase 5).
 * Le SOMENTE as visoes public_menu_* com a anon key (sem sessao, sem
 * login): public_menu_tenants / _categories / _products (0007) e
 * public_menu_branding / _settings / _product_images (0013). Nunca a
 * consulta do Manager e nunca as tabelas diretas. O acesso anonimo so
 * funciona com a 0013 aplicada no banco ao vivo (politicas anonimas
 * restritas); sem ela, as visoes devolvem 0 linhas e o Menu mostra o
 * estado "restaurante nao encontrado" - nunca dados de outro tenant.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, serverEnv } from "@/lib/env";
import { PRODUCT_IMAGES_BUCKET } from "@/lib/manager/storage";
import { pickFirstImage } from "@/modules/menu/helpers";
import type {
  MenuAddonGroup,
  MenuBranding,
  MenuCategory,
  MenuCategoryWithProducts,
  MenuData,
  MenuProduct,
  MenuSettings,
  MenuTable,
  MenuTenant,
} from "@/modules/menu/types";

/* ---------------- cliente anonimo (sem sessao) ---------------- */

/** Cliente anonimo do Menu, ou null sem Supabase configurado. Sem cookies:
 * o consumidor do Menu nao tem login e nao ha sessao para refrescar. */
export function createMenuClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  return createClient(serverEnv.supabaseUrl, serverEnv.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/* ---------------- identificacao do restaurante ---------------- */

/**
 * Identificador do restaurante para a busca: o slug do subdominio
 * (header x-tenant-slug do middleware) vence; sem ele, o parametro da
 * rota /menu/[domain] (slug ou dominio completo).
 */
export function resolveTenantIdentifier(headerSlug: string | null, param: string): string {
  const slug = (headerSlug ?? "").trim();
  if (slug) return slug;
  return param.trim();
}

/** Busca pura (testavel): dominio exato primeiro, depois slug exato. */
export function findTenantByIdentifier(rows: MenuTenant[], identifier: string): MenuTenant | null {
  const id = identifier.toLowerCase().trim();
  if (!id) return null;
  return (
    rows.find((r) => r.domain.toLowerCase() === id) ??
    rows.find((r) => r.slug.toLowerCase() === id) ??
    null
  );
}

async function resolveMenuTenant(client: SupabaseClient, identifier: string): Promise<MenuTenant | null> {
  // Duas consultas exatas (dominio, depois slug) em vez de .or() com o
  // identificador interpolado: o valor vem da URL e nao e interpolado em
  // sintaxe PostgREST.
  for (const column of ["domain", "slug"] as const) {
    const { data, error } = await client
      .from("public_menu_tenants")
      .select("tenant_id, name, slug, domain")
      .eq(column, identifier)
      .limit(1);
    if (error) throw new Error(`Falha ao buscar restaurante: ${error.message}`);
    if (data && data.length > 0) return data[0] as MenuTenant;
  }
  return null;
}

/* ---------------- URL publica de imagem ---------------- */

/** URL publica de uma imagem do bucket product-images (bucket PUBLIC).
 * Sem Supabase configurado ou sem caminho, null (sem imagem quebrada). */
export function publicMenuImageUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath || !serverEnv.supabaseUrl) return null;
  return `${serverEnv.supabaseUrl}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/${storagePath}`;
}

/* ---------------- carregamento do cardapio ---------------- */

interface ProductImageRow {
  product_id: string;
  storage_path: string;
  sort_order: number;
}

async function loadMenuRows(client: SupabaseClient, tenantId: string) {
  const [categoriesRes, productsRes, imagesRes, brandingRes, settingsRes] = await Promise.all([
    client
      .from("public_menu_categories")
      .select("id, tenant_id, name, sort_order")
      .eq("tenant_id", tenantId)
      .order("sort_order", { ascending: true }),
    client
      .from("public_menu_products")
      .select("id, tenant_id, category_id, name, description, price_cents, is_available, is_featured, sort_order")
      .eq("tenant_id", tenantId)
      .order("sort_order", { ascending: true }),
    client
      .from("public_menu_product_images")
      .select("product_id, storage_path, sort_order")
      .eq("tenant_id", tenantId)
      .order("sort_order", { ascending: true }),
    client
      .from("public_menu_branding")
      .select("tenant_id, logo_path, banner_path, primary_color, secondary_color, typography, template_slug, template_name, template_base_config")
      .eq("tenant_id", tenantId)
      .limit(1),
    client
      .from("public_menu_settings")
      .select("tenant_id, opening_hours, external_links, contacts, menu_options")
      .eq("tenant_id", tenantId)
      .limit(1),
  ]);
  for (const [label, res] of [
    ["categorias", categoriesRes],
    ["produtos", productsRes],
    ["imagens", imagesRes],
    ["identidade", brandingRes],
    ["configuracoes", settingsRes],
  ] as const) {
    if (res.error) throw new Error(`Falha ao carregar ${label} do cardapio: ${res.error.message}`);
  }
  // Adicionais (0016): se as visoes ainda nao existem ao vivo, o Menu
  // segue como vitrine sem adicionais — nunca quebra por isso.
  const [addonGroupsRes, addonOptionsRes, productAddonsRes] = await Promise.all([
    client.from("public_menu_addon_groups").select("id, tenant_id, name, is_required, min_choices, max_choices").eq("tenant_id", tenantId),
    client.from("public_menu_addon_options").select("id, tenant_id, group_id, name, extra_price_cents, is_available").eq("tenant_id", tenantId),
    client.from("public_menu_product_addons").select("tenant_id, product_id, group_id").eq("tenant_id", tenantId),
  ]);
  const addonsByProduct: Record<string, MenuAddonGroup[]> = {};
  if (!addonGroupsRes.error && !addonOptionsRes.error && !productAddonsRes.error) {
    const optionsByGroup = new Map<string, MenuAddonGroup["options"]>();
    for (const o of (addonOptionsRes.data ?? []) as { id: string; group_id: string; name: string; extra_price_cents: number }[]) {
      const list = optionsByGroup.get(o.group_id) ?? [];
      list.push({ id: o.id, name: o.name, extra_price_cents: o.extra_price_cents });
      optionsByGroup.set(o.group_id, list);
    }
    const groupById = new Map<string, MenuAddonGroup>();
    for (const g of (addonGroupsRes.data ?? []) as Omit<MenuAddonGroup, "options">[]) {
      groupById.set(g.id, { ...g, options: optionsByGroup.get(g.id) ?? [] });
    }
    for (const link of (productAddonsRes.data ?? []) as { product_id: string; group_id: string }[]) {
      const group = groupById.get(link.group_id);
      if (!group || group.options.length === 0) continue;
      const list = addonsByProduct[link.product_id] ?? [];
      list.push(group);
      addonsByProduct[link.product_id] = list;
    }
  }

  // Mesas (0020): visao ausente ao vivo = lista vazia; QR continua
  // funcionando e a escolha manual avisa que nao esta disponivel.
  const tablesRes = await client
    .from("public_menu_tables")
    .select("id, tenant_id, number, label")
    .eq("tenant_id", tenantId)
    .order("number", { ascending: true });
  const tables: MenuTable[] = tablesRes.error
    ? []
    : ((tablesRes.data ?? []) as { id: string; number: number; label: string | null }[]).map((t) => ({
        id: t.id,
        number: t.number,
        label: t.label,
      }));

  return {
    tables,
    addonsByProduct,
    categories: (categoriesRes.data ?? []) as MenuCategory[],
    products: (productsRes.data ?? []) as Omit<MenuProduct, "image_url">[],
    images: (imagesRes.data ?? []) as ProductImageRow[],
    branding: ((brandingRes.data ?? [])[0] ?? null) as MenuBranding | null,
    settings: ((settingsRes.data ?? [])[0] ?? null) as MenuSettings | null,
  };
}

/**
 * Carrega o cardapio publico de um restaurante pelo slug ou dominio.
 * Retorna null quando o restaurante nao existe / nao esta ativo / nao
 * esta publicado (ou sem Supabase configurado): a pagina mostra o estado
 * "restaurante nao encontrado", nunca um erro 500. Lanca erro apenas em
 * falha de leitura do banco (a pagina mostra "indisponivel").
 */
export async function loadMenu(identifier: string): Promise<MenuData | null> {
  const client = createMenuClient();
  if (!client) return null;
  const tenant = await resolveMenuTenant(client, identifier);
  if (!tenant) return null;
  const rows = await loadMenuRows(client, tenant.tenant_id);

  const imagesByProduct = new Map<string, ProductImageRow[]>();
  for (const img of rows.images) {
    const list = imagesByProduct.get(img.product_id) ?? [];
    list.push(img);
    imagesByProduct.set(img.product_id, list);
  }

  const categories: MenuCategoryWithProducts[] = rows.categories.map((category) => ({
    ...category,
    products: rows.products
      .filter((p) => p.category_id === category.id)
      .map((p) => ({
        ...p,
        image_url: publicMenuImageUrl(pickFirstImage(imagesByProduct.get(p.id) ?? [])),
      })),
  }));

  const branding: MenuBranding | null = rows.branding
    ? {
        ...rows.branding,
        logo_url: publicMenuImageUrl(rows.branding.logo_path),
        banner_url: publicMenuImageUrl(rows.branding.banner_path),
      }
    : null;

  return { tenant, branding, settings: rows.settings, categories, addonsByProduct: rows.addonsByProduct, tables: rows.tables };
}

/* ---------------- manifest instalavel do cardapio (PWA) ---------------- */

/**
 * Dados leves para o manifest por restaurante: nome/slug da visao
 * public_menu_tenants e logo/cor da public_menu_branding. Null quando
 * o restaurante nao existe/nao esta publicado (a rota responde 404,
 * nunca dados de outro tenant).
 */
export async function loadMenuManifestInfo(
  identifier: string,
): Promise<{ name: string; slug: string; logoUrl: string | null; primaryColor: string | null } | null> {
  const client = createMenuClient();
  if (!client) return null;
  const tenant = await resolveMenuTenant(client, identifier);
  if (!tenant) return null;
  const { data, error } = await client
    .from("public_menu_branding")
    .select("logo_path, primary_color")
    .eq("tenant_id", tenant.tenant_id)
    .limit(1);
  if (error) throw new Error(`Falha ao carregar identidade do cardapio: ${error.message}`);
  const branding = (data ?? [])[0] as { logo_path: string | null; primary_color: string | null } | undefined;
  return {
    name: tenant.name,
    slug: tenant.slug,
    logoUrl: publicMenuImageUrl(branding?.logo_path),
    primaryColor: branding?.primary_color ?? null,
  };
}
