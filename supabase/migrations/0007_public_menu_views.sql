-- DAYVI FOOD - 0007: visoes publicas do Menu (Fase 1, secao 4)
-- O Menu le APENAS estas visoes - nunca a consulta do Manager.
-- Expoe somente: tenant ativo, categorias ativas e campos publicos do produto.
-- NUNCA: preco de custo, dados internos, dados de outros tenants.
-- security_invoker=true: a visao respeita as politicas do usuario que consulta.

create or replace view public.public_menu_tenants
with (security_invoker = true) as
select t.id as tenant_id, t.name, t.slug, d.domain
from public.tenants t
join public.tenant_domains d on d.tenant_id = t.id
where t.status = 'active' and t.deleted_at is null and d.deleted_at is null;

create or replace view public.public_menu_categories
with (security_invoker = true) as
select c.id, c.tenant_id, c.name, c.sort_order
from public.categories c
join public.tenants t on t.id = c.tenant_id
where c.is_active and c.deleted_at is null and t.status = 'active' and t.deleted_at is null;

create or replace view public.public_menu_products
with (security_invoker = true) as
select p.id, p.tenant_id, p.category_id, p.name, p.description,
       p.price_cents, p.is_available, p.is_featured, p.sort_order
from public.products p
join public.categories c on c.id = p.category_id
join public.tenants t on t.id = p.tenant_id
where p.deleted_at is null and c.is_active and c.deleted_at is null
  and t.status = 'active' and t.deleted_at is null;

grant select on public.public_menu_tenants to anon, authenticated;
grant select on public.public_menu_categories to anon, authenticated;
grant select on public.public_menu_products to anon, authenticated;
