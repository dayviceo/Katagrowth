-- DAYVI FOOD - 0013: acesso anonimo ao Menu publico (Fase 5)
-- Resolve o bloqueador conhecido da Fase 5: as visoes public_menu_* sao
-- security_invoker=true (0007) e a 0008 nao criou NENHUMA politica de
-- leitura anonima, por isso, com FORCE RLS, um consumidor anonimo do Menu
-- via anon key enxerga 0 linhas em todas as tabelas por tras das visoes.
--
-- DECISAO: opcao (a) - politicas SELECT restritas para o papel `anon`,
-- uma por tabela lida pelo Menu. Rejeitada a opcao (b) (visoes
-- security_definer) porque ela contornaria o RLS e transferiria o
-- isolamento para o codigo da visao: com security_invoker + politicas
-- anonimas restritas, o isolamento continua sendo aplicado pelo proprio
-- Postgres em CADA tabela, e qualquer leitura futura (visao nova, tabela
-- direta) passa pelo mesmo filtro. As politicas sao permissivas (OR) como
-- as demais da 0008: a politica anonima soma-se as de membro/admin, sem
-- enfraquece-las, e so permite SELECT - nunca INSERT/UPDATE/DELETE.
--
-- RESTRICOES (cada politica so expoe dado publico de tenant ativo):
-- - tenants: status = 'active' e deleted_at IS NULL.
-- - tenant_domains: dominio nao removido, de tenant ativo.
-- - categories: ativa, nao removida, de tenant ativo.
-- - products: nao removido, categoria ativa e nao removida, tenant ativo.
--   (Nao filtra is_available: o produto indisponivel PRECISA aparecer no
--   Menu, esmaecido e sem acao de pedido - Fase 5.)
-- - product_images: approved = true, nao removida, produto nao removido,
--   categoria ativa, tenant ativo. Imagem nao aprovada nunca aparece.
-- - tenant_branding / tenant_settings: somente de tenant ativo.
-- - templates: somente templates ativos (configuracao publica da
--   plataforma: slug/nome/base_config; sem dado de tenant).
-- NENHUMA outra tabela ganha politica anonima: pedidos, assinaturas,
-- membros, leads, auditoria e dados internos continuam invisiveis ao anon.
--
-- Alem das politicas, cria 3 visoes publicas (mesmo padrao da 0007,
-- security_invoker=true, SELECT concedido a anon/authenticated) para os
-- dados que o Menu tambem precisa e que nao estavam em visao nenhuma:
-- public_menu_branding (logo/cores/template), public_menu_settings
-- (horarios/links/contatos) e public_menu_product_images (fotos aprovadas).
-- O Menu continua lendo SOMENTE visoes public_menu_* - nunca as tabelas
-- diretas e nunca a consulta do Manager.
--
-- IDEMPOTENTE e segura: DROP POLICY IF EXISTS + CREATE POLICY, e
-- CREATE OR REPLACE VIEW. Rodar duas vezes e no-op. So referencia colunas
-- que existem nas migrations do repo (0002/0004/0005/0007): nao usa as
-- colunas legadas do banco ao vivo (categories.position,
-- products.image_path / products.is_active).
-- NAO APLICADA NO BANCO AO VIVO NESTA FASE: aplicar no SQL Editor do
-- Supabase (projeto katagrowth-food) antes do primeiro teste do Menu ao
-- vivo - ver docs/fase-5-relatorio-abertura.md, secao 8, item 1.

-- tenants: anonimo so ve tenants ativos e nao removidos.
drop policy if exists "tenants_menu_anon_read" on public.tenants;
create policy "tenants_menu_anon_read" on public.tenants for select to anon
  using (status = 'active' and deleted_at is null);

-- tenant_domains: dominio nao removido, de tenant ativo.
drop policy if exists "tenant_domains_menu_anon_read" on public.tenant_domains;
create policy "tenant_domains_menu_anon_read" on public.tenant_domains for select to anon
  using (
    deleted_at is null
    and exists (
      select 1 from public.tenants t
      where t.id = tenant_domains.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

-- categories: ativa, nao removida, de tenant ativo.
drop policy if exists "categories_menu_anon_read" on public.categories;
create policy "categories_menu_anon_read" on public.categories for select to anon
  using (
    is_active
    and deleted_at is null
    and exists (
      select 1 from public.tenants t
      where t.id = categories.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

-- products: nao removido, categoria ativa e nao removida, tenant ativo.
drop policy if exists "products_menu_anon_read" on public.products;
create policy "products_menu_anon_read" on public.products for select to anon
  using (
    deleted_at is null
    and exists (
      select 1 from public.categories c
      where c.id = products.category_id
        and c.is_active
        and c.deleted_at is null
    )
    and exists (
      select 1 from public.tenants t
      where t.id = products.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

-- product_images: so aprovadas, nao removidas, produto/categoria/tenant validos.
drop policy if exists "product_images_menu_anon_read" on public.product_images;
create policy "product_images_menu_anon_read" on public.product_images for select to anon
  using (
    approved
    and deleted_at is null
    and exists (
      select 1 from public.products p
      where p.id = product_images.product_id
        and p.deleted_at is null
    )
    and exists (
      select 1 from public.products p
      join public.categories c on c.id = p.category_id
      where p.id = product_images.product_id
        and c.is_active
        and c.deleted_at is null
    )
    and exists (
      select 1 from public.tenants t
      where t.id = product_images.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

-- tenant_branding: somente de tenant ativo (logo/cores/template sao publicos).
drop policy if exists "tenant_branding_menu_anon_read" on public.tenant_branding;
create policy "tenant_branding_menu_anon_read" on public.tenant_branding for select to anon
  using (
    exists (
      select 1 from public.tenants t
      where t.id = tenant_branding.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

-- tenant_settings: somente de tenant ativo (horarios/links/contatos publicos).
drop policy if exists "tenant_settings_menu_anon_read" on public.tenant_settings;
create policy "tenant_settings_menu_anon_read" on public.tenant_settings for select to anon
  using (
    exists (
      select 1 from public.tenants t
      where t.id = tenant_settings.tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

-- templates: somente templates ativos (config publica da plataforma).
drop policy if exists "templates_menu_anon_read" on public.templates;
create policy "templates_menu_anon_read" on public.templates for select to anon
  using (is_active);

-- Visao publica de identidade: tenant ativo, template (se houver) e cores.
create or replace view public.public_menu_branding
with (security_invoker = true) as
select b.tenant_id, b.logo_path, b.banner_path, b.primary_color,
       b.secondary_color, b.typography,
       tpl.slug as template_slug, tpl.name as template_name,
       tpl.base_config as template_base_config
from public.tenant_branding b
left join public.templates tpl on tpl.id = b.template_id
join public.tenants t on t.id = b.tenant_id
where t.status = 'active' and t.deleted_at is null;

-- Visao publica de configuracoes: horarios, links externos e contatos.
create or replace view public.public_menu_settings
with (security_invoker = true) as
select s.tenant_id, s.opening_hours, s.external_links, s.contacts,
       s.menu_options
from public.tenant_settings s
join public.tenants t on t.id = s.tenant_id
where t.status = 'active' and t.deleted_at is null;

-- Visao publica de fotos: somente imagens aprovadas, com produto e
-- categoria validos e tenant ativo. Ordenar por sort_order no Menu.
create or replace view public.public_menu_product_images
with (security_invoker = true) as
select i.id, i.tenant_id, i.product_id, i.storage_path, i.sort_order
from public.product_images i
join public.products p on p.id = i.product_id
join public.categories c on c.id = p.category_id
join public.tenants t on t.id = i.tenant_id
where i.approved and i.deleted_at is null
  and p.deleted_at is null
  and c.is_active and c.deleted_at is null
  and t.status = 'active' and t.deleted_at is null;

grant select on public.public_menu_branding to anon, authenticated;
grant select on public.public_menu_settings to anon, authenticated;
grant select on public.public_menu_product_images to anon, authenticated;
