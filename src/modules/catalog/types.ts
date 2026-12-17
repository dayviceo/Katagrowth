/** catalog - tipos. Categorias, produtos, imagens e adicionais. */
export interface TenantRef { tenant_id: string }

export interface Category {
  id: string;
  tenant_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  tenant_id: string;
  category_id: string;
  name: string;
  description: string | null;
  price_cents: number;
  /** Custo direto interno (0024); null = nao cadastrado. */
  cost_cents: number | null;
  is_available: boolean;
  is_featured: boolean;
  sort_order: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductImage {
  id: string;
  tenant_id: string;
  product_id: string;
  storage_path: string;
  sort_order: number;
  approved: boolean;
  deleted_at: string | null;
  created_at: string;
}

export interface AddonGroup {
  id: string;
  tenant_id: string;
  name: string;
  is_required: boolean;
  min_choices: number;
  max_choices: number;
  deleted_at: string | null;
  created_at: string;
}

export interface AddonOption {
  id: string;
  tenant_id: string;
  group_id: string;
  name: string;
  extra_price_cents: number;
  is_available: boolean;
  deleted_at: string | null;
  created_at: string;
}

/** Etapa da montagem passo a passo (0022), ordenada por sort_order. */
export interface ProductAssemblyStep {
  id: string;
  tenant_id: string;
  product_id: string;
  title: string;
  instruction: string | null;
  sort_order: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductAddonGroup {
  id: string;
  tenant_id: string;
  product_id: string;
  group_id: string;
  created_at: string;
}
