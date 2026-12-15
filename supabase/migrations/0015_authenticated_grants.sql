-- DAYVI FOOD - 0015: GRANTs do papel authenticated (registro + Fase 7)
--
-- HISTORICO (duplicidade de numero, documentada de proposito):
-- existem DOIS arquivos 0014 neste repo. O 0014_menu_anon_grants.sql
-- (somente SELECT para anon, tabelas do Menu) foi aplicado ao vivo.
-- O 0014_menu_auth_grants.sql, mais antigo e mais amplo, ficou
-- marcado "NAO APLICADA NO BANCO AO VIVO" e nunca entrou inteiro.
-- Nenhum dos dois e apagado nem renomeado: o fluxo de push snapshot
-- nao deleta arquivos do GitHub, e renomear criaria divergencia.
-- Esta 0015 e o registro canonico e idempotente.
--
-- O QUE JA ESTA AO VIVO: em 2026-12-15, apos o login do Manager cair
-- em error=notenant, os GRANTs abaixo da secao 1 foram aplicados
-- manualmente via SQL Editor do Supabase (projeto katagrowth-food)
-- e o Manager destravou. Rodar esta migration de novo e no-op
-- nessa parte (GRANT repetido nao muda nada).
--
-- O QUE AINDA PRECISA SER APLICADO AO VIVO: a secao 2 (tables,
-- qr_codes, audit_logs) nao fez parte da aplicacao manual. Sem ela,
-- o CRUD de mesas/QR da Fase 7 pode falhar com permission denied.
-- Aplicar esta migration inteira no SQL Editor antes de testar a
-- Fase 7 ao vivo.
--
-- SEGURANCA: GRANT sem policy nao expoe nada. O RLS forcado (0008)
-- continua decidindo quais linhas cada membro ve (tenant_id em
-- user_tenant_ids() / platform_admin). Nenhuma policy muda aqui.

-- Secao 1: aplicado manualmente ao vivo em 2026-12-15 (registro).
grant select, insert, update, delete on public.tenant_members to authenticated;
grant select, insert, update, delete on public.tenants to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.tenant_branding to authenticated;
grant select, insert, update, delete on public.tenant_settings to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.product_images to authenticated;
grant select, insert, update, delete on public.addon_groups to authenticated;
grant select, insert, update, delete on public.addon_options to authenticated;
grant select, insert, update, delete on public.tenant_domains to authenticated;
grant select, insert, update, delete on public.plans to authenticated;
grant select, insert, update, delete on public.templates to authenticated;
grant select, insert, update, delete on public.subscriptions to authenticated;
grant select, insert, update, delete on public.support_tickets to authenticated;

-- Secao 2: necessario para a Fase 7 (mesas, QR Codes, auditoria do
-- Manager). Ainda nao aplicado ao vivo na data desta migration.
grant select, insert, update, delete on public."tables" to authenticated;
grant select, insert, update, delete on public.qr_codes to authenticated;
grant select, insert, update, delete on public.audit_logs to authenticated;
