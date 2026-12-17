-- KataGrowth - 0026: DELIVERY POR ZONA + MAPA
-- Origem: mapa 2026-12-17 (docs/mapa-funcionalidades-apis-gratuitas-2026-12-17.md).
-- 1) delivery_zones: zonas editaveis por tenant (bairros e/ou raio km,
--    taxa, pedido minimo, tempo estimado, ativa, ordem).
-- 2) geocode_cache: coordenada por endereco normalizado (por tenant,
--    RLS) p/ nunca repetir chamada externa (BrasilAPI/Geoapify).
-- 3) orders: endereco estruturado + zona resolvida + lat/lng do
--    destino (interno: so equipe do tenant; acompanhamento publico
--    nao seleciona lat/lng no servidor).
-- Leitura publica das zonas ATIVAS via view public_menu_delivery_zones
-- (checkout mostra zona/taxa antes de confirmar; servidor recalcula).
-- GRANTS completos authenticated/service_role; anon so select nas
-- zonas ativas de tenant ativo (policy) + view.
-- IDEMPOTENTE. Aplicar ANTES do deploy (codigo le colunas/tabelas novas).

create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  neighborhoods text[] not null default '{}',
  radius_km numeric(6,2) check (radius_km is null or (radius_km > 0 and radius_km <= 200)),
  fee_cents integer not null default 0 check (fee_cents >= 0 and fee_cents <= 100000),
  min_order_cents integer not null default 0 check (min_order_cents >= 0 and min_order_cents <= 1000000),
  eta_minutes integer check (eta_minutes is null or (eta_minutes >= 1 and eta_minutes <= 600)),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(neighborhoods) > 0 or radius_km is not null)
);
create index if not exists delivery_zones_tenant_active_idx
  on public.delivery_zones (tenant_id, is_active, sort_order)
  where deleted_at is null;
drop trigger if exists delivery_zones_updated_at on public.delivery_zones;
create trigger delivery_zones_updated_at before update on public.delivery_zones
  for each row execute function public.set_updated_at();

alter table public.delivery_zones enable row level security;
alter table public.delivery_zones force row level security;
drop policy if exists "delivery_zones_member_all" on public.delivery_zones;
create policy "delivery_zones_member_all" on public.delivery_zones for all
  using (tenant_id in (select public.user_tenant_ids()))
  with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "delivery_zones_service_role" on public.delivery_zones;
create policy "delivery_zones_service_role" on public.delivery_zones for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "delivery_zones_menu_anon_read" on public.delivery_zones;
create policy "delivery_zones_menu_anon_read" on public.delivery_zones for select to anon
  using (
    is_active and deleted_at is null
    and exists (
      select 1 from public.tenants t
      where t.id = delivery_zones.tenant_id
        and t.status = 'active' and t.deleted_at is null
    )
  );
grant select, insert, update, delete on public.delivery_zones to authenticated;
grant select, insert, update, delete on public.delivery_zones to service_role;
grant select on public.delivery_zones to anon;

create or replace view public.public_menu_delivery_zones
  with (security_invoker = true) as
  select id, tenant_id, name, neighborhoods, radius_km, fee_cents,
         min_order_cents, eta_minutes, sort_order
  from public.delivery_zones
  where is_active and deleted_at is null;
grant select on public.public_menu_delivery_zones to anon, authenticated;

create table if not exists public.geocode_cache (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  address_key text not null check (char_length(address_key) between 3 and 300),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  source text not null check (source in ('brasilapi', 'geoapify')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, address_key)
);
alter table public.geocode_cache enable row level security;
alter table public.geocode_cache force row level security;
drop policy if exists "geocode_cache_member_read" on public.geocode_cache;
create policy "geocode_cache_member_read" on public.geocode_cache for select
  using (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "geocode_cache_service_role" on public.geocode_cache;
create policy "geocode_cache_service_role" on public.geocode_cache for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
grant select on public.geocode_cache to authenticated;
grant select, insert, update, delete on public.geocode_cache to service_role;

alter table public.orders
  add column if not exists delivery_zone_id uuid
    references public.delivery_zones (id) on delete set null,
  add column if not exists delivery_zone_name text,
  add column if not exists delivery_eta_minutes integer
    check (delivery_eta_minutes is null or (delivery_eta_minutes >= 1 and delivery_eta_minutes <= 600)),
  add column if not exists delivery_latitude double precision
    check (delivery_latitude is null or delivery_latitude between -90 and 90),
  add column if not exists delivery_longitude double precision
    check (delivery_longitude is null or delivery_longitude between -180 and 180),
  add column if not exists delivery_cep text,
  add column if not exists delivery_street text,
  add column if not exists delivery_number text,
  add column if not exists delivery_district text,
  add column if not exists delivery_complement text,
  add column if not exists delivery_city text,
  add column if not exists delivery_uf text;

comment on column public.orders.delivery_latitude is
  'Coordenada do destino (0026), interna da equipe. Nunca no acompanhamento publico.';
