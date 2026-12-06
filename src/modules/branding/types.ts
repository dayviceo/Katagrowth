/** branding - tipos. Templates e identidade visual do tenant. */
export interface TenantRef { tenant_id: string }

export interface Template {
  id: string;
  slug: string;
  name: string;
  base_config: Record<string, unknown>;
  is_active: boolean;
}

export interface TenantBranding {
  id: string;
  tenant_id: string;
  template_id: string | null;
  logo_path: string | null;
  banner_path: string | null;
  primary_color: string | null;
  secondary_color: string | null;
  typography: string | null;
}

export interface TenantSettings {
  id: string;
  tenant_id: string;
  opening_hours: Record<string, { open: string; close: string }>;
  external_links: Record<string, unknown>;
  contacts: Record<string, unknown>;
  menu_options: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}
