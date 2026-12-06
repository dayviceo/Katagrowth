-- DAYVI FOOD - 0014: grants de leitura anonima para as visoes do Menu
-- Correcao encontrada no teste ao vivo da Fase 5 (2026-12-06): as visoes
-- public_menu_* sao security_invoker=true (0007/0013), ou seja, quem
-- consulta a visao e o papel `anon`. A 0013 criou as politicas RLS
-- anonimas restritas, mas ninguem concedeu SELECT nas TABELAS base ao
-- anon - politica sem privilegio nao libera nada. Resultado ao vivo:
-- 42501 "permission denied for table ..." em todas as visoes, e o Menu
-- publico nao le nenhuma linha.
--
-- Este GRANT e seguro SOMENTE porque as politicas da 0013 (*_menu_anon_read)
-- ja restringem o anon a SELECT de dado publico de tenant ativo
-- (status='active', nao removido, categoria ativa, imagem aprovada).
-- Sem a 0013, este grant abriria as tabelas inteiras ao anon.
-- Nunca conceder INSERT/UPDATE/DELETE ao anon nestas tabelas.
-- Idempotente: GRANT repetido e no-op.

grant select on public.tenants to anon;
grant select on public.tenant_domains to anon;
grant select on public.categories to anon;
grant select on public.products to anon;
grant select on public.product_images to anon;
grant select on public.tenant_branding to anon;
grant select on public.tenant_settings to anon;
grant select on public.templates to anon;
