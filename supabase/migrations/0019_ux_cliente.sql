-- KataGrowth - 0019: UX do cliente (avaliacao + cancelamento dos dois lados)
-- Origem: video/relato do Dayvidson em 2026-12-15 22:12 -03 (teste
-- delivery KG-F2CW e retirada KG-STBD ao vivo).
--
-- O QUE ESTA MIGRATION FAZ:
-- 1. Avaliacao do pedido pelo cliente: rating (1-5, uma unica vez,
--    somente apos concluir), rating_comment opcional e rated_at.
-- 2. Cancelamento com registro: cancel_reason (motivo opcional),
--    cancelled_by ('customer' | 'restaurant') e cancelled_at. Cliente
--    cancela sozinho apenas enquanto o pedido esta 'received';
--    restaurante cancela pelo modal do Manager. Historico continua em
--    order_status_history e auditoria em audit_logs.
--
-- SEGURANCA: NENHUM grant/policy anon novo. Escrita do cliente e feita
-- no servidor com service_role apos validar o public_token (mesmo
-- padrao da criacao de pedido na 0016); authenticated ja tem grant em
-- orders (0016) e a RLS de tenant continua valendo.
--
-- IDEMPOTENTE (add column if not exists). NAO APLICADA AO VIVO NESTA
-- ENTREGA: aplicar inteira no SQL Editor do Supabase (projeto
-- katagrowth-food) junto do deploy desta entrega — o codigo le as
-- colunas novas na listagem/acompanhamento.

alter table public.orders
  add column if not exists rating smallint
    check (rating is null or (rating >= 1 and rating <= 5)),
  add column if not exists rating_comment text,
  add column if not exists rated_at timestamptz,
  add column if not exists cancel_reason text,
  add column if not exists cancelled_by text
    check (cancelled_by is null or cancelled_by in ('customer', 'restaurant')),
  add column if not exists cancelled_at timestamptz;

comment on column public.orders.rating is
  'Avaliacao do cliente 1-5 (0019): uma vez, apos concluir, via token.';
comment on column public.orders.cancelled_by is
  'Quem cancelou (0019): customer (so em received) ou restaurant.';
