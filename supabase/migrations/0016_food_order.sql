-- KataGrowth - 0016: FOOD ORDER (pedidos) — delivery + presencial por mesa
-- Decisao do Dayvidson (2026-12-15): pedidos puxados para ANTES da
-- Fase 8/Asaas. Pagamento nesta entrega e apenas REGISTRADO (Pix,
-- dinheiro, cartao na entrega/mesa): nenhum gateway, nenhuma cobranca
-- online. O enum order_status real (0001) e:
--   received -> accepted -> preparing -> completed (+ cancelled)
--
-- O QUE ESTA MIGRATION FAZ:
-- 1. Colunas que faltam em orders: fulfillment (table/delivery/pickup),
--    snapshot do numero da mesa, endereco/referencia, forma de
--    pagamento registrada, subtotal e taxa separados do total,
--    public_token (acompanhamento do cliente sem login, nao
--    adivinhavel), short_code (codigo curto exibido) e
--    idempotency_key (duplo toque nao duplica pedido).
-- 2. Snapshot de nomes em order_items.product_name e
--    order_item_addons.addon_name (precos ja eram snapshot em 0006):
--    mudar o cardapio depois nao muda o historico do pedido.
-- 3. Visoes publicas de adicionais (grupos/opcoes/vinculo) + politicas
--    anonimas restritas, mesmo padrao da 0013: o Menu publico precisa
--    mostrar adicionais para montar o carrinho. So tenant ativo, sem
--    deletados, opcao disponivel. NENHUMA politica anonima em orders:
--    anon continua sem acesso direto as tabelas de pedidos; a criacao
--    do pedido e feita no servidor com service_role apos validacao.
-- 4. Politicas service_role que faltavam (FORCE RLS da 0008 exige
--    politica explicita): escrita em orders/order_items/
--    order_item_addons/order_status_history e leitura do catalogo,
--    QR/mesas e configuracoes para validar o pedido no servidor.
-- 5. GRANTs authenticated em orders/order_items/order_item_addons/
--    order_status_history (mesma licao da 0015: policy sem grant =
--    permission denied no Manager) e grants explicitos service_role.
-- 6. Indices de listagem/acompanhamento.
--
-- Configuracao de pedidos (aceitar pedidos, taxa, pedido minimo,
-- tempo estimado) NAO ganha coluna nova: vive em
-- tenant_settings.menu_options.orders (jsonb ja exposto ao Menu pela
-- visao public_menu_settings da 0013).
--
-- IDEMPOTENTE onde possivel (add column if not exists, drop policy if
-- exists, create or replace view, create index if not exists).
-- NAO APLICADA NO BANCO AO VIVO NESTA ENTREGA: aplicar inteira no SQL
-- Editor do Supabase (projeto katagrowth-food) antes do teste ao vivo
-- de pedidos. Sem ela, o Menu continua funcionando como vitrine
-- (adicionais vazios) e a criacao de pedido falha com erro honesto.

/* ---------------- 1. orders: colunas do pedido real ---------------- */

alter table public.orders
  add column if not exists fulfillment text not null default 'delivery'
    check (fulfillment in ('table', 'delivery', 'pickup')),
  add column if not exists table_number integer
    check (table_number is null or (table_number >= 1 and table_number <= 9999)),
  add column if not exists delivery_address text,
  add column if not exists address_reference text,
  add column if not exists payment_method text
    check (payment_method is null or payment_method in ('pix', 'cash', 'card')),
  add column if not exists subtotal_cents integer not null default 0
    check (subtotal_cents >= 0),
  add column if not exists delivery_fee_cents integer not null default 0
    check (delivery_fee_cents >= 0),
  add column if not exists public_token text,
  add column if not exists short_code text,
  add column if not exists idempotency_key text;

create unique index if not exists orders_public_token_uidx
  on public.orders (public_token) where public_token is not null;
create unique index if not exists orders_idempotency_uidx
  on public.orders (tenant_id, idempotency_key) where idempotency_key is not null;
create index if not exists orders_tenant_created_idx
  on public.orders (tenant_id, created_at desc);
create index if not exists orders_tenant_status_created_idx
  on public.orders (tenant_id, status, created_at desc);

/* ---------------- 2. snapshot de nomes ---------------- */

alter table public.order_items
  add column if not exists product_name text;
alter table public.order_item_addons
  add column if not exists addon_name text;

/* ---------------- 3. adicionais publicos (Menu) ---------------- */

-- addon_groups: grupo nao removido, de tenant ativo.
drop policy if exists "addon_groups_menu_anon_read" on public.addon_groups;
create policy "addon_groups_menu_anon_read" on public.addon_groups for select to anon
  using (
    deleted_at is null
    and exists (
      select 1 from public.tenants t
      where t.id = addon_groups.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

-- addon_options: opcao disponivel, nao removida, grupo valido, tenant ativo.
drop policy if exists "addon_options_menu_anon_read" on public.addon_options;
create policy "addon_options_menu_anon_read" on public.addon_options for select to anon
  using (
    is_available
    and deleted_at is null
    and exists (
      select 1 from public.addon_groups g
      where g.id = addon_options.group_id
        and g.deleted_at is null
    )
    and exists (
      select 1 from public.tenants t
      where t.id = addon_options.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

-- product_addon_groups: vinculo de produto/grupo validos, tenant ativo.
drop policy if exists "product_addon_groups_menu_anon_read" on public.product_addon_groups;
create policy "product_addon_groups_menu_anon_read" on public.product_addon_groups for select to anon
  using (
    exists (
      select 1 from public.products p
      where p.id = product_addon_groups.product_id
        and p.deleted_at is null
    )
    and exists (
      select 1 from public.addon_groups g
      where g.id = product_addon_groups.group_id
        and g.deleted_at is null
    )
    and exists (
      select 1 from public.tenants t
      where t.id = product_addon_groups.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

grant select on public.addon_groups to anon;
grant select on public.addon_options to anon;
grant select on public.product_addon_groups to anon;

create or replace view public.public_menu_addon_groups
  with (security_invoker = true) as
  select id, tenant_id, name, is_required, min_choices, max_choices
  from public.addon_groups;

create or replace view public.public_menu_addon_options
  with (security_invoker = true) as
  select id, tenant_id, group_id, name, extra_price_cents, is_available
  from public.addon_options;

create or replace view public.public_menu_product_addons
  with (security_invoker = true) as
  select tenant_id, product_id, group_id
  from public.product_addon_groups;

grant select on public.public_menu_addon_groups to anon, authenticated;
grant select on public.public_menu_addon_options to anon, authenticated;
grant select on public.public_menu_product_addons to anon, authenticated;

/* ---------------- 4. service_role (servidor valida e grava) ---------------- */

drop policy if exists "orders_service_role" on public.orders;
create policy "orders_service_role" on public.orders for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "order_items_service_role" on public.order_items;
create policy "order_items_service_role" on public.order_items for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "order_item_addons_service_role" on public.order_item_addons;
create policy "order_item_addons_service_role" on public.order_item_addons for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "order_status_history_service_role" on public.order_status_history;
create policy "order_status_history_service_role" on public.order_status_history for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

-- Leitura para validar o pedido (precos do banco, token da mesa, config).
drop policy if exists "products_service_role_read" on public.products;
create policy "products_service_role_read" on public.products for select
  using (auth.role() = 'service_role');
drop policy if exists "addon_groups_service_role_read" on public.addon_groups;
create policy "addon_groups_service_role_read" on public.addon_groups for select
  using (auth.role() = 'service_role');
drop policy if exists "addon_options_service_role_read" on public.addon_options;
create policy "addon_options_service_role_read" on public.addon_options for select
  using (auth.role() = 'service_role');
drop policy if exists "product_addon_groups_service_role_read" on public.product_addon_groups;
create policy "product_addon_groups_service_role_read" on public.product_addon_groups for select
  using (auth.role() = 'service_role');
drop policy if exists "qr_codes_service_role_read" on public.qr_codes;
create policy "qr_codes_service_role_read" on public.qr_codes for select
  using (auth.role() = 'service_role');
drop policy if exists "tables_service_role_read" on public."tables";
create policy "tables_service_role_read" on public."tables" for select
  using (auth.role() = 'service_role');
drop policy if exists "tenant_settings_service_role_read" on public.tenant_settings;
create policy "tenant_settings_service_role_read" on public.tenant_settings for select
  using (auth.role() = 'service_role');

/* ---------------- 5. GRANTs ---------------- */

grant select, insert, update, delete on public.orders to authenticated;
grant select, insert, update, delete on public.order_items to authenticated;
grant select, insert, update, delete on public.order_item_addons to authenticated;
grant select, insert, update, delete on public.order_status_history to authenticated;

grant select, insert, update, delete on public.orders to service_role;
grant select, insert, update, delete on public.order_items to service_role;
grant select, insert, update, delete on public.order_item_addons to service_role;
grant select, insert, update, delete on public.order_status_history to service_role;
grant select on public.products to service_role;
grant select on public.addon_groups to service_role;
grant select on public.addon_options to service_role;
grant select on public.product_addon_groups to service_role;
grant select on public.qr_codes to service_role;
grant select on public."tables" to service_role;
grant select on public.tenant_settings to service_role;
