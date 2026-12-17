/** menu - tipos publicos do FOOD MENU (Fase 5).
 * Somente campos expostos pelas visoes public_menu_* (0007 e 0013).
 * Nenhum campo interno (custo, dados de membro, assinatura) existe aqui.
 */

/** Restaurante, como exposto por public_menu_tenants. */
export interface MenuTenant {
  tenant_id: string;
  name: string;
  slug: string;
  domain: string;
}

/** Categoria ativa, como exposta por public_menu_categories. */
export interface MenuCategory {
  id: string;
  tenant_id: string;
  name: string;
  sort_order: number;
}

/** Produto, como exposto por public_menu_products + foto aprovada. */
export interface MenuProduct {
  id: string;
  tenant_id: string;
  category_id: string;
  name: string;
  description: string | null;
  price_cents: number;
  is_available: boolean;
  is_featured: boolean;
  sort_order: number;
  /** URL publica da primeira imagem aprovada, ou null sem foto. */
  image_url: string | null;
}

export interface MenuCategoryWithProducts extends MenuCategory {
  products: MenuProduct[];
}

/** Identidade, como exposta por public_menu_branding (0013). */
export interface MenuBranding {
  tenant_id: string;
  logo_path: string | null;
  banner_path: string | null;
  /** URLs publicas resolvidas no servidor (null sem logo/banner). */
  logo_url: string | null;
  banner_url: string | null;
  primary_color: string | null;
  secondary_color: string | null;
  typography: string | null;
  template_slug: string | null;
  template_name: string | null;
  template_base_config: Record<string, unknown>;
}

/** Configuracoes, como expostas por public_menu_settings (0013).
 * Mesmas chaves que o Manager salva (Fase 4): contacts.whatsapp /
 * contacts.instagram / contacts.address e external_links.delivery_url.
 */
export interface MenuSettings {
  tenant_id: string;
  opening_hours: Record<string, { open: string; close: string }>;
  external_links: Record<string, unknown>;
  contacts: Record<string, unknown>;
  menu_options: Record<string, unknown>;
}

/** Grupo de adicionais público (public_menu_addon_groups, 0016). */
export interface MenuAddonOption {
  id: string;
  name: string;
  extra_price_cents: number;
}

export interface MenuAddonGroup {
  id: string;
  name: string;
  is_required: boolean;
  min_choices: number;
  max_choices: number;
  options: MenuAddonOption[];
}

/** Mesa ativa para escolha manual no checkout (public_menu_tables, 0020/0022). */
export interface MenuTable {
  id: string;
  number: number;
  label: string | null;
  /** Nome da area de servico (0022); null sem area/migration antiga. */
  area_name: string | null;
  /** Foto do local da mesa ou da area (0022), ja resolvida; null sem foto. */
  image_url: string | null;
}

/** Zona de entrega ativa pública (public_menu_delivery_zones, 0026). */
export interface MenuDeliveryZone {
  id: string;
  name: string;
  neighborhoods: string[];
  radius_km: number | null;
  fee_cents: number;
  min_order_cents: number;
  eta_minutes: number | null;
  sort_order: number;
}

/** Cardápio completo carregado para renderizar o Menu. */
export interface MenuData {
  tenant: MenuTenant;
  branding: MenuBranding | null;
  settings: MenuSettings | null;
  categories: MenuCategoryWithProducts[];
  /** Adicionais por produto (vazio antes da migration 0016 ao vivo). */
  addonsByProduct: Record<string, MenuAddonGroup[]>;
  /** Mesas ativas p/ escolha manual (vazio antes da 0020 ao vivo). */
  tables: MenuTable[];
  /** Zonas de entrega ativas (vazio antes da 0026 ao vivo). */
  deliveryZones: MenuDeliveryZone[];
}

/** Variantes de template (slugs de templates, 0004). Fase 5 aplica a
 * variante como estilo sobre o MESMO layout - não sao 4 designs
 * distintos (a personalizacao completa de template e a Fase 6). */
export type TemplateVariant = "minimal" | "premium" | "fast_food" | "natural";
