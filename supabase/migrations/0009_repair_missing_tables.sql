-- DAYVI FOOD - 0009: reparo das tabelas ausentes (0005/0006)
-- Diagnostico 2026-12-05 no projeto Supabase "katagrowth-food"
-- (ref qktujtlbbrzovkqmoytv): 0001-0005 foram rodadas via SQL Editor e
-- reportaram sucesso, mas o diagnostico (information_schema.tables)
-- mostrou apenas 17 tabelas. Faltavam 6 tabelas de 0005 e todas as 5 de
-- 0006, que falhou com ERROR 42P01 relation "public.tables" does not exist.
-- Esta migracao recria EXATAMENTE as 11 tabelas ausentes, com as mesmas
-- definicoes de 0005/0006 (colunas, tipos, defaults, checks, FKs, uniques).
-- IDEMPOTENTE e segura: CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT
-- EXISTS / DROP TRIGGER IF EXISTS + CREATE TRIGGER. Nao recria tabelas
-- que ja existem, nao altera tabelas existentes, nao remove nada.
-- NAO RODAR 0006 novamente: esta migracao ja cria as tabelas dele.
-- Ordem: respeita as FKs (addon_options <- addon_groups;
-- product_addon_groups <- products/addon_groups; qr_codes/orders <- "tables";
-- order_items <- orders; order_item_addons <- order_items/addon_options).
-- Nao toca em public.product_options (tabela orfa no banco, ausente das
-- migracoes e do codigo - investigar depois, nao usar, nao remover).

-- 0005: product_images (FK products)
create table if not exists public.product_images (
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
create index if not exists product_images_tenant_idx on public.product_images (tenant_id);
create index if not exists product_images_product_idx on public.product_images (product_id);
drop trigger if exists product_images_updated_at on public.product_images;
create trigger product_images_updated_at before update on public.product_images
  for each row execute function public.set_updated_at();

-- 0005: addon_groups
create table if not exists public.addon_groups (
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
create index if not exists addon_groups_tenant_idx on public.addon_groups (tenant_id);
drop trigger if exists addon_groups_updated_at on public.addon_groups;
create trigger addon_groups_updated_at before update on public.addon_groups
  for each row execute function public.set_updated_at();

-- 0005: addon_options (FK addon_groups)
create table if not exists public.addon_options (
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
create index if not exists addon_options_tenant_idx on public.addon_options (tenant_id);
create index if not exists addon_options_group_idx on public.addon_options (group_id);
drop trigger if exists addon_options_updated_at on public.addon_options;
create trigger addon_options_updated_at before update on public.addon_options
  for each row execute function public.set_updated_at();

-- 0005: product_addon_groups (FK products, addon_groups; unique product+group)
create table if not exists public.product_addon_groups (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  group_id uuid not null references public.addon_groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, group_id)
);
create index if not exists product_addon_groups_tenant_idx on public.product_addon_groups (tenant_id);
drop trigger if exists product_addon_groups_updated_at on public.product_addon_groups;
create trigger product_addon_groups_updated_at before update on public.product_addon_groups
  for each row execute function public.set_updated_at();

-- 0005: "tables" (nome citado; unique tenant+number)
create table if not exists public."tables" (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  number integer not null,
  label text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, number)
);
create index if not exists tables_tenant_idx on public."tables" (tenant_id);
drop trigger if exists tables_updated_at on public."tables";
create trigger tables_updated_at before update on public."tables"
  for each row execute function public.set_updated_at();

-- 0005: qr_codes (FK "tables")
create table if not exists public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  destination text not null check (destination in ('menu', 'table')),
  table_id uuid references public."tables" (id) on delete set null,
  token text not null unique,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists qr_codes_tenant_idx on public.qr_codes (tenant_id);
drop trigger if exists qr_codes_updated_at on public.qr_codes;
create trigger qr_codes_updated_at before update on public.qr_codes
  for each row execute function public.set_updated_at();

-- 0006: orders (FK "tables"; status order_status, default 'received')
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  table_id uuid references public."tables" (id) on delete set null,
  customer_name text,
  customer_contact text,
  status order_status not null default 'received',
  total_cents integer not null default 0 check (total_cents >= 0),
  notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_tenant_idx on public.orders (tenant_id);
create index if not exists orders_status_idx on public.orders (status);
drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- 0006: order_items (FK orders, products; preco CONGELADO unit_price_cents)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  quantity integer not null check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists order_items_tenant_idx on public.order_items (tenant_id);
create index if not exists order_items_order_idx on public.order_items (order_id);
drop trigger if exists order_items_updated_at on public.order_items;
create trigger order_items_updated_at before update on public.order_items
  for each row execute function public.set_updated_at();

-- 0006: order_item_addons (FK order_items, addon_options; preco congelado)
create table if not exists public.order_item_addons (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  item_id uuid not null references public.order_items (id) on delete cascade,
  addon_option_id uuid references public.addon_options (id) on delete set null,
  price_cents integer not null check (price_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists order_item_addons_tenant_idx on public.order_item_addons (tenant_id);
create index if not exists order_item_addons_item_idx on public.order_item_addons (item_id);
drop trigger if exists order_item_addons_updated_at on public.order_item_addons;
create trigger order_item_addons_updated_at before update on public.order_item_addons
  for each row execute function public.set_updated_at();

-- 0006: order_status_history (FK orders; sem trigger updated_at no original -
-- historico e append-only, nao se atualiza; replicado exatamente assim)
create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status order_status,
  to_status order_status not null,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists order_status_history_tenant_idx on public.order_status_history (tenant_id);
create index if not exists order_status_history_order_idx on public.order_status_history (order_id);

-- 0006: studio_assets (FK products; status studio_asset_status)
create table if not exists public.studio_assets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  original_path text,
  treated_path text,
  status studio_asset_status not null default 'original',
  history jsonb not null default '[]'::jsonb,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists studio_assets_tenant_idx on public.studio_assets (tenant_id);
create index if not exists studio_assets_product_idx on public.studio_assets (product_id);
drop trigger if exists studio_assets_updated_at on public.studio_assets;
create trigger studio_assets_updated_at before update on public.studio_assets
  for each row execute function public.set_updated_at();
