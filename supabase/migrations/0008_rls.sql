-- DAYVI FOOD - 0008: Row Level Security (Fase 1, secao 4)
-- RLS ativado e FORCADO em todas as tabelas privadas, sem excecao.
-- Camada 1 de 3 do isolamento. Camada 2 = validacao no backend (Zod +
-- tenant da sessao, nunca do cliente). Camada 3 = suite tests/isolation.
-- Politicas sao permissivas (OR): basta UMA permitir para a linha passar.
-- service_role contorna RLS por padrao, EXCETO com FORCE: por isso ha
-- politicas explicitas para auth.role() = 'service_role' onde o servidor
-- precisa escrever (audit_logs, domain_events, billing_events).

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where user_id = auth.uid() and global_role = 'platform_admin'
  );
$$;

create or replace function public.user_tenant_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select tenant_id from public.tenant_members where user_id = auth.uid();
$$;


alter table public.tenant_domains enable row level security;
alter table public.tenant_domains force row level security;
drop policy if exists "tenant_domains_tenant_access" on public.tenant_domains;
create policy "tenant_domains_tenant_access" on public.tenant_domains for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "tenant_domains_admin_read" on public.tenant_domains;
create policy "tenant_domains_admin_read" on public.tenant_domains for select using (public.is_platform_admin());

alter table public.subscriptions enable row level security;
alter table public.subscriptions force row level security;
drop policy if exists "subscriptions_tenant_access" on public.subscriptions;
create policy "subscriptions_tenant_access" on public.subscriptions for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "subscriptions_admin_read" on public.subscriptions;
create policy "subscriptions_admin_read" on public.subscriptions for select using (public.is_platform_admin());

alter table public.billing_events enable row level security;
alter table public.billing_events force row level security;
drop policy if exists "billing_events_tenant_access" on public.billing_events;
create policy "billing_events_tenant_access" on public.billing_events for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "billing_events_service_role" on public.billing_events;
create policy "billing_events_service_role" on public.billing_events for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "billing_events_admin_read" on public.billing_events;
create policy "billing_events_admin_read" on public.billing_events for select using (public.is_platform_admin());

alter table public.support_tickets enable row level security;
alter table public.support_tickets force row level security;
drop policy if exists "support_tickets_tenant_access" on public.support_tickets;
create policy "support_tickets_tenant_access" on public.support_tickets for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "support_tickets_admin_read" on public.support_tickets;
create policy "support_tickets_admin_read" on public.support_tickets for select using (public.is_platform_admin());

alter table public.audit_logs enable row level security;
alter table public.audit_logs force row level security;
drop policy if exists "audit_logs_tenant_access" on public.audit_logs;
create policy "audit_logs_tenant_access" on public.audit_logs for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "audit_logs_service_role" on public.audit_logs;
create policy "audit_logs_service_role" on public.audit_logs for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "audit_logs_admin_read" on public.audit_logs;
create policy "audit_logs_admin_read" on public.audit_logs for select using (public.is_platform_admin());

alter table public.domain_events enable row level security;
alter table public.domain_events force row level security;
drop policy if exists "domain_events_tenant_access" on public.domain_events;
create policy "domain_events_tenant_access" on public.domain_events for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "domain_events_service_role" on public.domain_events;
create policy "domain_events_service_role" on public.domain_events for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "domain_events_admin_read" on public.domain_events;
create policy "domain_events_admin_read" on public.domain_events for select using (public.is_platform_admin());

alter table public.tenant_branding enable row level security;
alter table public.tenant_branding force row level security;
drop policy if exists "tenant_branding_tenant_access" on public.tenant_branding;
create policy "tenant_branding_tenant_access" on public.tenant_branding for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "tenant_branding_admin_read" on public.tenant_branding;
create policy "tenant_branding_admin_read" on public.tenant_branding for select using (public.is_platform_admin());

alter table public.tenant_settings enable row level security;
alter table public.tenant_settings force row level security;
drop policy if exists "tenant_settings_tenant_access" on public.tenant_settings;
create policy "tenant_settings_tenant_access" on public.tenant_settings for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "tenant_settings_admin_read" on public.tenant_settings;
create policy "tenant_settings_admin_read" on public.tenant_settings for select using (public.is_platform_admin());

alter table public.categories enable row level security;
alter table public.categories force row level security;
drop policy if exists "categories_tenant_access" on public.categories;
create policy "categories_tenant_access" on public.categories for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "categories_admin_read" on public.categories;
create policy "categories_admin_read" on public.categories for select using (public.is_platform_admin());

alter table public.products enable row level security;
alter table public.products force row level security;
drop policy if exists "products_tenant_access" on public.products;
create policy "products_tenant_access" on public.products for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "products_admin_read" on public.products;
create policy "products_admin_read" on public.products for select using (public.is_platform_admin());

alter table public.product_images enable row level security;
alter table public.product_images force row level security;
drop policy if exists "product_images_tenant_access" on public.product_images;
create policy "product_images_tenant_access" on public.product_images for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "product_images_admin_read" on public.product_images;
create policy "product_images_admin_read" on public.product_images for select using (public.is_platform_admin());

alter table public.addon_groups enable row level security;
alter table public.addon_groups force row level security;
drop policy if exists "addon_groups_tenant_access" on public.addon_groups;
create policy "addon_groups_tenant_access" on public.addon_groups for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "addon_groups_admin_read" on public.addon_groups;
create policy "addon_groups_admin_read" on public.addon_groups for select using (public.is_platform_admin());

alter table public.addon_options enable row level security;
alter table public.addon_options force row level security;
drop policy if exists "addon_options_tenant_access" on public.addon_options;
create policy "addon_options_tenant_access" on public.addon_options for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "addon_options_admin_read" on public.addon_options;
create policy "addon_options_admin_read" on public.addon_options for select using (public.is_platform_admin());

alter table public.product_addon_groups enable row level security;
alter table public.product_addon_groups force row level security;
drop policy if exists "product_addon_groups_tenant_access" on public.product_addon_groups;
create policy "product_addon_groups_tenant_access" on public.product_addon_groups for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "product_addon_groups_admin_read" on public.product_addon_groups;
create policy "product_addon_groups_admin_read" on public.product_addon_groups for select using (public.is_platform_admin());

alter table public."tables" enable row level security;
alter table public."tables" force row level security;
drop policy if exists "tables_tenant_access" on public."tables";
create policy "tables_tenant_access" on public."tables" for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "tables_admin_read" on public."tables";
create policy "tables_admin_read" on public."tables" for select using (public.is_platform_admin());

alter table public.qr_codes enable row level security;
alter table public.qr_codes force row level security;
drop policy if exists "qr_codes_tenant_access" on public.qr_codes;
create policy "qr_codes_tenant_access" on public.qr_codes for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "qr_codes_admin_read" on public.qr_codes;
create policy "qr_codes_admin_read" on public.qr_codes for select using (public.is_platform_admin());

alter table public.orders enable row level security;
alter table public.orders force row level security;
drop policy if exists "orders_tenant_access" on public.orders;
create policy "orders_tenant_access" on public.orders for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "orders_admin_read" on public.orders;
create policy "orders_admin_read" on public.orders for select using (public.is_platform_admin());

alter table public.order_items enable row level security;
alter table public.order_items force row level security;
drop policy if exists "order_items_tenant_access" on public.order_items;
create policy "order_items_tenant_access" on public.order_items for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "order_items_admin_read" on public.order_items;
create policy "order_items_admin_read" on public.order_items for select using (public.is_platform_admin());

alter table public.order_item_addons enable row level security;
alter table public.order_item_addons force row level security;
drop policy if exists "order_item_addons_tenant_access" on public.order_item_addons;
create policy "order_item_addons_tenant_access" on public.order_item_addons for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "order_item_addons_admin_read" on public.order_item_addons;
create policy "order_item_addons_admin_read" on public.order_item_addons for select using (public.is_platform_admin());

alter table public.order_status_history enable row level security;
alter table public.order_status_history force row level security;
drop policy if exists "order_status_history_tenant_access" on public.order_status_history;
create policy "order_status_history_tenant_access" on public.order_status_history for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "order_status_history_admin_read" on public.order_status_history;
create policy "order_status_history_admin_read" on public.order_status_history for select using (public.is_platform_admin());

alter table public.studio_assets enable row level security;
alter table public.studio_assets force row level security;
drop policy if exists "studio_assets_tenant_access" on public.studio_assets;
create policy "studio_assets_tenant_access" on public.studio_assets for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "studio_assets_admin_read" on public.studio_assets;
create policy "studio_assets_admin_read" on public.studio_assets for select using (public.is_platform_admin());

alter table public.leads enable row level security;
alter table public.leads force row level security;
drop policy if exists "leads_tenant_access" on public.leads;
create policy "leads_tenant_access" on public.leads for all using (tenant_id in (select public.user_tenant_ids())) with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "leads_admin_read" on public.leads;
create policy "leads_admin_read" on public.leads for select using (public.is_platform_admin());


-- tenants: o membro le apenas os seus tenants; o admin le todos.
alter table public.tenants enable row level security;
alter table public.tenants force row level security;
drop policy if exists "tenants_member_read" on public.tenants;
create policy "tenants_member_read" on public.tenants for select using (id in (select public.user_tenant_ids()));
drop policy if exists "tenants_admin_read" on public.tenants;
create policy "tenants_admin_read" on public.tenants for select using (public.is_platform_admin());
drop policy if exists "tenants_service_role" on public.tenants;
create policy "tenants_service_role" on public.tenants for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

-- tenant_members: leitura pelo proprio usuario ou por membro do mesmo tenant;
-- escrita apenas via service_role/admin nesta fase (convite de membro chega na Fase 3).
alter table public.tenant_members enable row level security;
alter table public.tenant_members force row level security;
drop policy if exists "tenant_members_read" on public.tenant_members;
create policy "tenant_members_read" on public.tenant_members for select using (
  user_id = auth.uid() or tenant_id in (select public.user_tenant_ids()) or public.is_platform_admin()
);
drop policy if exists "tenant_members_service_role" on public.tenant_members;
create policy "tenant_members_service_role" on public.tenant_members for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

-- profiles: cada usuario le/edita o proprio perfil; admin le todos.
alter table public.profiles enable row level security;
alter table public.profiles force row level security;
drop policy if exists "profiles_own" on public.profiles;
create policy "profiles_own" on public.profiles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "profiles_admin_read" on public.profiles;
create policy "profiles_admin_read" on public.profiles for select using (public.is_platform_admin());
drop policy if exists "profiles_service_role" on public.profiles;
create policy "profiles_service_role" on public.profiles for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

-- plans / templates: leitura para qualquer usuario autenticado; escrita so admin.
alter table public.plans enable row level security;
alter table public.plans force row level security;
drop policy if exists "plans_read" on public.plans;
create policy "plans_read" on public.plans for select using (auth.role() = 'authenticated');
drop policy if exists "plans_admin_write" on public.plans;
create policy "plans_admin_write" on public.plans for all using (public.is_platform_admin()) with check (public.is_platform_admin());

alter table public.templates enable row level security;
alter table public.templates force row level security;
drop policy if exists "templates_read" on public.templates;
create policy "templates_read" on public.templates for select using (auth.role() = 'authenticated');
drop policy if exists "templates_admin_write" on public.templates;
create policy "templates_admin_write" on public.templates for all using (public.is_platform_admin()) with check (public.is_platform_admin());
