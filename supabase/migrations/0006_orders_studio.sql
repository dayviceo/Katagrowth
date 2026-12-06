-- DAYVI FOOD - 0006: pedidos e studio (Dominio 4)
-- Fase 1, secao 3.1 e secao 12. Preco CONGELADO no item do pedido: mudar o
-- preco no catalogo nunca altera pedidos ja feitos nem relatorios antigos.

create table public.orders (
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
create index orders_tenant_idx on public.orders (tenant_id);
create index orders_status_idx on public.orders (status);
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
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
create index order_items_tenant_idx on public.order_items (tenant_id);
create index order_items_order_idx on public.order_items (order_id);
create trigger order_items_updated_at before update on public.order_items
  for each row execute function public.set_updated_at();

create table public.order_item_addons (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  item_id uuid not null references public.order_items (id) on delete cascade,
  addon_option_id uuid references public.addon_options (id) on delete set null,
  price_cents integer not null check (price_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index order_item_addons_tenant_idx on public.order_item_addons (tenant_id);
create index order_item_addons_item_idx on public.order_item_addons (item_id);
create trigger order_item_addons_updated_at before update on public.order_item_addons
  for each row execute function public.set_updated_at();

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status order_status,
  to_status order_status not null,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index order_status_history_tenant_idx on public.order_status_history (tenant_id);
create index order_status_history_order_idx on public.order_status_history (order_id);

create table public.studio_assets (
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
create index studio_assets_tenant_idx on public.studio_assets (tenant_id);
create index studio_assets_product_idx on public.studio_assets (product_id);
create trigger studio_assets_updated_at before update on public.studio_assets
  for each row execute function public.set_updated_at();
