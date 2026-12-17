-- KataGrowth - 0025: Contas a pagar/receber + Fluxo de caixa 30 dias
-- Origem: mapa 2026-12-17 (docs/mapa-funcionalidades-apis-gratuitas-2026-12-17.md),
-- sprint seguinte ao P1 (0024, v0.34.0 ao vivo).
--
-- SEMANTICA (declarada na tela e no relatorio da sprint):
--   paid_at IS NULL  = previsto/aberto (conta a pagar ou a receber)
--   paid_at NOT NULL = realizado (ja foi pago/recebido)
--   due_date         = vencimento (padrao: a data do lancamento)
--
-- BACKFILL HONESTO: todos os lancamentos existentes eram tratados como
-- realizados nos relatorios (receita/despesa do periodo por entry_date).
-- Para os totais historicos NAO mudarem, o backfill marca tudo como
-- realizado: due_date = entry_date e paid_at = entry_date a meio-dia
-- UTC (meio-dia evita virada de data por fuso em qualquer leitura).
-- O backfill roda DENTRO do bloco que cria a coluna: reaplicar o arquivo
-- depois nao toca em previsto legitimo criado apos a 0025.
--
-- GRANTS: a tabela ja tem grants + RLS de tenant (0018). Nada novo
-- exposto; grant repetido e no-op so para completar authenticated/
-- service_role. Nada para anon.
-- IDEMPOTENTE. Aplicar ANTES do deploy da sprint (o codigo le
-- due_date/paid_at; deploy antes = erro de coluna no Financeiro).

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'finance_entries' and column_name = 'due_date'
  ) then
    alter table public.finance_entries add column due_date date;
    update public.finance_entries set due_date = entry_date where due_date is null;
  end if;
end $$;

alter table public.finance_entries alter column due_date set not null;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'finance_entries' and column_name = 'paid_at'
  ) then
    alter table public.finance_entries add column paid_at timestamptz;
    update public.finance_entries
    set paid_at = (entry_date::timestamp + interval '12 hours') at time zone 'UTC'
    where paid_at is null;
  end if;
end $$;

comment on column public.finance_entries.due_date is
  'Vencimento do lancamento (0025). Padrao = entry_date.';
comment on column public.finance_entries.paid_at is
  'Realizado em (0025). Null = previsto/aberto; preenchido = pago/recebido.';

create index if not exists finance_entries_tenant_due_active_idx
  on public.finance_entries (tenant_id, due_date, id)
  where deleted_at is null;

grant select, insert, update, delete on public.finance_entries to authenticated;
grant select, insert, update, delete on public.finance_entries to service_role;
