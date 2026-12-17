-- KataGrowth - 0022: CADASTRO VISUAL (Etapa 2)
-- Origem: referencias visuais do Dayvidson (2026-12-16/17): produto
-- com foto do prato + montagem passo a passo (infografico de receita:
-- foto, ingredientes, preparo numerado) e mesas/areas de servico com
-- foto real do local (Salao Interno, Varanda, Deck, Area VIP...).
-- A Etapa 3 (KDS da cozinha) le product_assembly_steps ordenado por
-- sort_order; esta migration so cria o cadastro.
--
-- ORDEM DE APLICACAO: aplicar esta migration INTEIRA no SQL Editor
-- (projeto katagrowth-food) ANTES do deploy da v0.29.0, como nas
-- sprints anteriores. Sem ela, as telas novas (montagem no produto,
-- areas/foto em /manager/qr) nao salvam; cardapio publico, carrinho,
-- pedidos, cozinha e garcom seguem funcionando (o codigo tolera a
-- visao antiga de mesas e a ausencia das etapas onde razoavel).
--
-- IDEMPOTENTE: create table/index if not exists, add column if not
-- exists, drop policy/trigger if exists + create. Rodar de novo e
-- no-op. Nenhuma mesa/produto existente e apagado ou alterado: area
-- e opcional (area_id nulo) e foto e opcional (photo_path nulo).
--
-- SEGURANCA / GRANTS (criterio documentado):
-- - product_assembly_steps: receita interna da cozinha. SEM grant
--   anon (o cliente nao ve a montagem). authenticated CRUD com RLS
--   de tenant; service_role CRUD + policy para a Etapa 3 ler no
--   servidor (KDS) depois de validar a funcao de quem pede.
-- - service_areas: nome/foto da area APARECEM no fluxo publico do
--   cliente (faixa "Mesa N" do cardapio e escolha manual de mesa no
--   checkout), entao anon ganha SOMENTE select, com policy restrita
--   a area nao removida de tenant ativo (mesmo padrao de
--   tables_menu_anon_read da 0020). Escrita: authenticated (RLS de
--   tenant) e service_role (servidor).
-- - tables.area_id / tables.photo_path: colunas novas em tabela que
--   ja tem grants (0015 authenticated, 0020 anon select). Nenhum
--   grant novo em tables.
-- - public_menu_tables: visao recriada com colunas novas NO FIM
--   (area_name, photo_path, area_photo_path), security_invoker=true;
--   grant select anon/authenticated repetido (idempotente). A visao
--   so expoe nome da area e caminhos de foto de mesa ativa — nenhum
--   dado de membro, pedido ou custo.
-- - Fotos ficam no bucket publico existente product-images (pastas
--   {tenant}/venue/areas|tables/...), como logo/banner/produto. Sem
--   bucket novo e sem servico pago.

/* ---- 1. product_assembly_steps: montagem passo a passo ---- */

create table if not exists public.product_assembly_steps (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  instruction text check (instruction is null or char_length(instruction) <= 300),
  sort_order integer not null default 0 check (sort_order >= 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists product_assembly_steps_tenant_idx
  on public.product_assembly_steps (tenant_id);
create index if not exists product_assembly_steps_product_idx
  on public.product_assembly_steps (product_id, sort_order)
  where deleted_at is null;
drop trigger if exists product_assembly_steps_updated_at on public.product_assembly_steps;
create trigger product_assembly_steps_updated_at before update on public.product_assembly_steps
  for each row execute function public.set_updated_at();

comment on table public.product_assembly_steps is
  'Montagem passo a passo do produto (0022): etapas ordenadas por sort_order, lidas pelo KDS na Etapa 3. Receita interna, sem acesso anon.';
comment on column public.product_assembly_steps.title is
  'Titulo curto da etapa, ex.: "1o base", "2o proteina", "3o molhos" (0022).';
comment on column public.product_assembly_steps.instruction is
  'Instrucao curta opcional da etapa (molhos, acompanhamentos, finalizacao) (0022).';

alter table public.product_assembly_steps enable row level security;
alter table public.product_assembly_steps force row level security;
drop policy if exists "product_assembly_steps_tenant_access" on public.product_assembly_steps;
create policy "product_assembly_steps_tenant_access" on public.product_assembly_steps for all
  using (tenant_id in (select public.user_tenant_ids()))
  with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "product_assembly_steps_admin_read" on public.product_assembly_steps;
create policy "product_assembly_steps_admin_read" on public.product_assembly_steps for select
  using (public.is_platform_admin());
drop policy if exists "product_assembly_steps_service_role" on public.product_assembly_steps;
create policy "product_assembly_steps_service_role" on public.product_assembly_steps for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

grant select, insert, update, delete on public.product_assembly_steps to authenticated;
grant select, insert, update, delete on public.product_assembly_steps to service_role;

/* ---- 2. service_areas: ambientes do restaurante ---- */

create table if not exists public.service_areas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  photo_path text,
  sort_order integer not null default 0 check (sort_order >= 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_areas_tenant_idx
  on public.service_areas (tenant_id);
-- Nome unico por restaurante entre areas ativas (sem caixa).
create unique index if not exists service_areas_tenant_name_uidx
  on public.service_areas (tenant_id, lower(btrim(name)))
  where deleted_at is null;
drop trigger if exists service_areas_updated_at on public.service_areas;
create trigger service_areas_updated_at before update on public.service_areas
  for each row execute function public.set_updated_at();

comment on table public.service_areas is
  'Areas de servico/ambientes (0022): Salao Interno, Varanda, Deck, Area VIP. Foto real do local em photo_path (bucket product-images).';
comment on column public.service_areas.photo_path is
  'Caminho da foto da area no bucket product-images (0022); nulo = sem foto.';

alter table public.service_areas enable row level security;
alter table public.service_areas force row level security;
drop policy if exists "service_areas_tenant_access" on public.service_areas;
create policy "service_areas_tenant_access" on public.service_areas for all
  using (tenant_id in (select public.user_tenant_ids()))
  with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "service_areas_admin_read" on public.service_areas;
create policy "service_areas_admin_read" on public.service_areas for select
  using (public.is_platform_admin());
drop policy if exists "service_areas_service_role" on public.service_areas;
create policy "service_areas_service_role" on public.service_areas for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
-- Leitura publica restrita: nome/foto da area aparecem na faixa de
-- mesa do cardapio e na escolha manual do checkout.
drop policy if exists "service_areas_menu_anon_read" on public.service_areas;
create policy "service_areas_menu_anon_read" on public.service_areas for select to anon
  using (
    deleted_at is null
    and exists (
      select 1 from public.tenants t
      where t.id = service_areas.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

grant select, insert, update, delete on public.service_areas to authenticated;
grant select, insert, update, delete on public.service_areas to service_role;
grant select on public.service_areas to anon;

/* ---- 3. tables: area (opcional) + foto do local (opcional) ---- */

alter table public."tables"
  add column if not exists area_id uuid
    references public.service_areas (id) on delete set null,
  add column if not exists photo_path text;

create index if not exists tables_area_idx
  on public."tables" (area_id)
  where area_id is not null;

comment on column public."tables".area_id is
  'Area de servico da mesa (0022); nulo = sem area (mesas existentes nao mudam). Excluir a area deixa a mesa sem area, nunca apaga a mesa.';
comment on column public."tables".photo_path is
  'Foto propria do local da mesa no bucket product-images (0022); nulo = usa a foto da area, se houver.';

/* ---- 4. public_menu_tables com area/foto para o fluxo do cliente ---- */
-- Colunas novas no FIM da visao (create or replace nao reordena as
-- existentes). security_invoker: quem le precisa de select nas
-- tabelas de base — tables (0020) e service_areas (secao 2 acima).

create or replace view public.public_menu_tables
  with (security_invoker = true) as
  select
    t.id,
    t.tenant_id,
    t.number,
    t.label,
    a.name as area_name,
    t.photo_path,
    a.photo_path as area_photo_path
  from public."tables" t
  left join public.service_areas a
    on a.id = t.area_id
    and a.tenant_id = t.tenant_id
    and a.deleted_at is null;

grant select on public.public_menu_tables to anon, authenticated;
