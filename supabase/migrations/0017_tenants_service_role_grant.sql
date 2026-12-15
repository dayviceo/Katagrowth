-- 0017_tenants_service_role_grant.sql
-- Registro da correcao aplicada ao vivo em 2026-12-15 (SQL Editor):
-- a criacao de pedidos (POST /api/orders) busca o restaurante em
-- public.tenants com service_role, mas a tabela nunca recebeu GRANT
-- para esse papel (o grant existia apenas em 0014_menu_auth_grants.sql,
-- nao aplicada ao vivo). Sem ele: permission denied -> erro generico
-- "Nao foi possivel registrar o pedido agora".
-- Idempotente: rodar de novo nao causa efeito colateral.

grant select on public.tenants to service_role;
