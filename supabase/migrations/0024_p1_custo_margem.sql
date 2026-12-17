-- KataGrowth - 0024: P1 custo e margem por prato
-- Origem: mapa 2026-12-17 (docs/mapa-funcionalidades-apis-gratuitas-2026-12-17.md).
-- 1) products.cost_cents: custo direto editavel do prato (nullable =
--    nao cadastrado; o sistema NUNCA inventa custo). Dado interno:
--    nenhuma view publica seleciona esta coluna.
-- 2) finance_settings.low_margin_threshold_percent: limiar (%) de
--    alerta de margem baixa, configuravel por tenant (padrao 20).
-- 3) Indice p/ leitura de tempos em order_status_history (Estatisticas).
-- Ficha tecnica com insumos fica para sprint proprio (declarado no
-- relatorio P1); cost_cents e a base que ela vai alimentar.
-- GRANTS: tabelas ja tem RLS por tenant; grants repetidos sao no-op
-- e completam authenticated/service_role. Nada para anon.
-- IDEMPOTENTE. Aplicar ANTES do deploy do P1 (o codigo le cost_cents).

alter table public.products
  add column if not exists cost_cents integer
    check (cost_cents is null or (cost_cents >= 0 and cost_cents <= 10000000));

comment on column public.products.cost_cents is
  'Custo direto do prato em centavos (0024), interno do Manager. Null = nao cadastrado.';

alter table public.finance_settings
  add column if not exists low_margin_threshold_percent integer not null default 20
    check (low_margin_threshold_percent >= 0 and low_margin_threshold_percent <= 100);

create index if not exists order_status_history_tenant_created_idx
  on public.order_status_history (tenant_id, created_at, id);

grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.products to service_role;
grant select, insert, update, delete on public.finance_settings to authenticated;
grant select, insert, update, delete on public.finance_settings to service_role;
grant select, insert, update, delete on public.order_status_history to authenticated;
grant select, insert, update, delete on public.order_status_history to service_role;
