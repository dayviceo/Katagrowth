-- KataGrowth - 0023: P0 NÚMEROS CONFIÁVEIS + CAIXA + EXPORTAÇÃO
-- Origem: auditoria 2026-12-17 (docs/mapa-funcionalidades-apis-gratuitas-2026-12-17.md).
-- O código parou de truncar em silêncio: Financeiro/Dashboard leem o
-- período inteiro com paginação exaustiva (.range página a página,
-- sem .limit arbitrário) e o fechamento de caixa quebra a receita
-- por orders.payment_method. Esta migration só adiciona índices
-- compostos parciais para essas leituras continuarem rápidas com
-- volume (ano inteiro / período personalizado).
--
-- POR QUE SEM RPC/VIEW NOVA: a agregação continua no calc testado do
-- app; paginação exaustiva soma tudo sem depender da ordem
-- migration→deploy (se esta migration atrasar, os números já estão
-- certos, só a consulta fica mais lenta). RPC de agregação pode
-- entrar depois como otimização, sem mudar número nenhum.
--
-- GRANTS: nenhum objeto novo exposto (só índices). Tabelas já têm
-- grants + RLS de tenant (0015/0016/0018). Nada para anon.
-- IDEMPOTENTE: create index if not exists. Aplicar inteira no SQL
-- Editor (projeto katagrowth-food) quando for publicar o sprint.

create index if not exists orders_tenant_created_active_idx
  on public.orders (tenant_id, created_at, id)
  where deleted_at is null;

create index if not exists order_items_tenant_order_idx
  on public.order_items (tenant_id, order_id, id);

create index if not exists order_item_addons_tenant_item_idx
  on public.order_item_addons (tenant_id, item_id);

create index if not exists finance_entries_tenant_date_active_idx
  on public.finance_entries (tenant_id, entry_date, id)
  where deleted_at is null;
