-- DAYVI FOOD - 0005: catalogo, mesas e QR codes (Dominio 3)
-- Fase 1, secao 3.1. Precos em centavos (integer) para evitar erro de float.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index categories_tenant_idx on public.categories (tenant_id);
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

create table public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  name text not null,
  description text,
  price_cents integer not null check (price_cents >= 0),
  is_available boolean not null default true,
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_tenant_idx on public.products (tenant_id);
create index products_category_idx on public.products (category_id);
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  sort_order integer not null default 0,
  approved boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_images_tenant_idx on public.product_images (tenant_id);
create index product_images_product_idx on public.product_images (product_id);
create trigger product_images_updated_at before update on public.product_images
  for each row execute function public.set_updated_at();

create table public.addon_groups (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  is_required boolean not null default false,
  min_choices integer not null default 0,
  max_choices integer not null default 1,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_choices >= min_choices)
);
create index addon_groups_tenant_idx on public.addon_groups (tenant_id);
create trigger addon_groups_updated_at before update on public.addon_groups
  for each row execute function public.set_updated_at();

create table public.addon_options (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  group_id uuid not null references public.addon_groups (id) on delete cascade,
  name text not null,
  extra_price_cents integer not null default 0 check (extra_price_cents >= 0),
  is_available boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index addon_options_tenant_idx on public.addon_options (tenant_id);
create index addon_options_group_idx on public.addon_options (group_id);
create trigger addon_options_updated_at before update on public.addon_options
  for each row execute function public.set_updated_at();

create table public.product_addon_groups (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  group_id uuid not null references public.addon_groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, group_id)
);
create index product_addon_groups_tenant_idx on public.product_addon_groups (tenant_id);
create trigger product_addon_groups_updated_at before update on public.product_addon_groups
  for each row execute function public.set_updated_at();

-- Nome "tables": palavra reservada em alguns contextos; sempre citada como "tables".
create table public."tables" (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  number integer not null,
  label text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, number)
);
create index tables_tenant_idx on public."tables" (tenant_id);
create trigger tables_updated_at before update on public."tables"
  for each row execute function public.set_updated_at();

create table public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  destination text not null check (destination in ('menu', 'table')),
  table_id uuid references public."tables" (id) on delete set null,
  token text not null unique,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index qr_codes_tenant_idx on public.qr_codes (tenant_id);
create trigger qr_codes_updated_at before update on public.qr_codes
  for each row execute function public.set_updated_at();
