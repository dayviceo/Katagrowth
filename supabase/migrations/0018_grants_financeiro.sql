-- KataGrowth - 0018: grants que faltavam + Financeiro do Manager
-- Origem: teste em video do Dayvidson em 2026-12-15 20:54 -03.
-- 1) Editar produto quebrava (Application error): a pagina consulta
--    product_addon_groups com o cliente de sessao, mas a tabela nunca
--    recebeu GRANT para authenticated ao vivo (o grant existia so no
--    0014_menu_auth_grants.sql, nunca aplicado inteiro — ver 0015).
-- 2) Estatisticas quebrava pelo mesmo motivo: domain_events sem grant.
-- 3) Auditoria completa de grants (codigo Manager/Master x migrations
--    aplicadas 0015+0016+0017): tambem faltavam billing_events
--    (Master > Assinatura > eventos), leads (Master > Leads, leitura
--    de sessao) e studio_assets (tabela privada, uso futuro do Studio).
--    templates JA tem grant na 0015. GRANT sem policy nao expoe nada:
--    o RLS forcado (0008) continua decidindo as linhas por tenant.
-- 4) service_role: leads/domain_events/audit_logs tem policy de
--    escrita do servidor (0008/0012), mas grant so existia no 0014 nao
--    aplicado; tenants ganhou select na 0017, mas o Master cria/edita
--    restaurante com service_role (insert/update). Completado aqui.
-- 5) Financeiro: finance_entries (despesas e outras receitas lancadas
--    a mao) e finance_settings (meta mensal de receita). A meta NAO
--    fica em tenant_settings.menu_options de proposito: menu_options e
--    exposto ao Menu publico pela visao public_menu_settings (0013) e
--    meta financeira e dado interno do restaurante.
-- IDEMPOTENTE: grants repetidos sao no-op; tabelas/policies/indices
-- com if not exists / drop policy if exists. Aplicar inteira no SQL
-- Editor do Supabase (projeto katagrowth-food) antes do teste ao vivo.

/* ---------- 1. grants authenticated que faltavam ---------- */

grant select, insert, update, delete on public.product_addon_groups to authenticated;
grant select, insert, update, delete on public.domain_events to authenticated;
grant select, insert, update, delete on public.billing_events to authenticated;
grant select, insert, update, delete on public.leads to authenticated;
grant select, insert, update, delete on public.studio_assets to authenticated;

/* ---------- 2. grants service_role que faltavam ---------- */

grant select, insert, update, delete on public.leads to service_role;
grant select, insert, update, delete on public.domain_events to service_role;
grant select, insert, update, delete on public.audit_logs to service_role;
grant insert, update on public.tenants to service_role;

/* ---------- 3. Financeiro: lancamentos manuais ---------- */

create table if not exists public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  entry_date date not null,
  description text not null check (char_length(description) between 1 and 160),
  category text not null check (category in (
    'insumos', 'aluguel', 'equipe', 'taxas', 'marketing', 'outros',
    'venda_avulsa', 'outra_receita'
  )),
  amount_cents integer not null check (amount_cents > 0 and amount_cents <= 100000000),
  created_by uuid references auth.users (id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_entries_tenant_date_idx
  on public.finance_entries (tenant_id, entry_date desc)
  where deleted_at is null;

drop trigger if exists finance_entries_updated_at on public.finance_entries;
create trigger finance_entries_updated_at before update on public.finance_entries
  for each row execute function public.set_updated_at();

alter table public.finance_entries enable row level security;
alter table public.finance_entries force row level security;
drop policy if exists "finance_entries_tenant_access" on public.finance_entries;
create policy "finance_entries_tenant_access" on public.finance_entries for all
  using (tenant_id in (select public.user_tenant_ids()))
  with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "finance_entries_admin_read" on public.finance_entries;
create policy "finance_entries_admin_read" on public.finance_entries for select
  using (public.is_platform_admin());

grant select, insert, update, delete on public.finance_entries to authenticated;

/* ---------- 4. Financeiro: meta mensal (dado interno) ---------- */

create table if not exists public.finance_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  monthly_goal_cents integer check (monthly_goal_cents is null or monthly_goal_cents > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists finance_settings_updated_at on public.finance_settings;
create trigger finance_settings_updated_at before update on public.finance_settings
  for each row execute function public.set_updated_at();

alter table public.finance_settings enable row level security;
alter table public.finance_settings force row level security;
drop policy if exists "finance_settings_tenant_access" on public.finance_settings;
create policy "finance_settings_tenant_access" on public.finance_settings for all
  using (tenant_id in (select public.user_tenant_ids()))
  with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "finance_settings_admin_read" on public.finance_settings;
create policy "finance_settings_admin_read" on public.finance_settings for select
  using (public.is_platform_admin());

grant select, insert, update, delete on public.finance_settings to authenticated;
