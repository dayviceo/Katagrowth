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
