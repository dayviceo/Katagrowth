-- DAYVI FOOD - 0011: adiciona tenant_id a billing_events
-- Bloqueador da 0008 encontrado em 2026-12-05 na verificacao sistematica
-- antes de rodar a 0008 no projeto Supabase "katagrowth-food"
-- (ref qktujtlbbrzovkqmoytv): a policy "billing_events_tenant_access" da
-- 0008 usa tenant_id, mas a tabela public.billing_events criada pela 0003
-- nao tem coluna tenant_id -- so subscription_id uuid NOT NULL
-- references subscriptions(id). Criar essa policy falharia com
-- ERROR 42703. Todas as outras policies da 0008 foram verificadas e
-- conferem com as suas tabelas; este e o unico desajuste.
-- Regra de design da Fase 1: toda tabela privada tem tenant_id.
-- subscriptions ja tem tenant_id uuid NOT NULL references tenants(id),
-- por isso o backfill deriva tenant_id via subscription_id.
-- billing_events tem 0 linhas no banco ao vivo (nenhum billing rodou
-- ainda), por isso o backfill e trivial -- mas o ficheiro funciona
-- tambem com linhas existentes.
-- IDEMPOTENTE e segura: ADD COLUMN IF NOT EXISTS; backfill so toca
-- linhas com tenant_id IS NULL; SET NOT NULL so roda quando nao resta
-- nenhum NULL (bloco DO com contagem); CREATE INDEX IF NOT EXISTS.
-- Rodar duas vezes e no-op. Funciona no banco ao vivo (billing_events
-- existe desde a 0003, subscriptions existe) e num banco novo construido
-- a partir do repo (0003 e depois 0011). Nao remove nem renomeia nada;
-- nao toca em product_options (orfa, ausente do repo -- nao usar,
-- nao remover).

alter table public.billing_events
  add column if not exists tenant_id uuid references public.tenants (id) on delete cascade;

-- Backfill: deriva tenant_id da subscription de cada evento, so onde
-- ainda esta NULL.
do $$
begin
  update public.billing_events b
     set tenant_id = s.tenant_id
    from public.subscriptions s
   where b.subscription_id = s.id
     and b.tenant_id is null;
end $$;

-- Torna a coluna NOT NULL, mas so quando nenhum NULL resta.
-- Se alguma linha ficar sem tenant (ex.: subscription sem tenant, o que
-- nao devia acontecer porque subscriptions.tenant_id e NOT NULL), o
-- bloco nao faz nada e a coluna fica nullable -- a 0008 continuara a
-- funcionar, e o problema fica visivel no diagnostico em vez de a
-- migracao falhar a meio.
do $$
begin
  if not exists (
    select 1 from public.billing_events where tenant_id is null
  ) then
    execute 'alter table public.billing_events alter column tenant_id set not null';
  end if;
end $$;

create index if not exists billing_events_tenant_idx
  on public.billing_events (tenant_id);
