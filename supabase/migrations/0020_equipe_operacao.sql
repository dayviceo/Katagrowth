-- KataGrowth - 0020: EQUIPE E OPERACAO (garcom, cozinha, entregador)
-- Ideia do Dayvidson em 2026-12-16 01:52 -03: dono cadastra
-- funcionarios com funcao; cada funcao tem sua tela; cozinha marca
-- pronto e o sistema atribui automaticamente um garcom (mesa) ou
-- entregador (delivery) DISPONIVEL, na fila justa; "indo levar" fica
-- ocupado; retirada avisa o cliente no balcao; cliente troca de modo
-- no checkout sem perder o carrinho (mesa manual inclusive).
--
-- COMO APLICAR (SQL Editor do Supabase, projeto katagrowth-food):
--   1) Selecione e rode SOMENTE a PARTE 1 (os alter type). Valores
--      novos de enum nao podem ser usados na mesma transacao em que
--      sao criados; rodando separado, nao ha esse risco.
--   2) Depois selecione e rode a PARTE 2 inteira.
-- Requer a 0019 aplicada antes (avaliacao/cancelamento).
-- IDEMPOTENTE: add value/column if not exists, drop policy if exists,
-- create table/index if not exists. Rodar de novo nao quebra nada.
--
-- SEGURANCA: escrita de equipe/disponibilidade/atribuicao e feita no
-- servidor com service_role DEPOIS de validar a funcao de quem pede
-- (a RLS de tenant_members continua so-leitura para membros: liberar
-- update por policy deixaria um garcom promover a propria funcao via
-- API). operation_settings: membro le, so o servidor escreve.
-- public_menu_tables expoe SO numero/rotulo de mesa ativa de tenant
-- ativo, para a escolha manual no checkout; nenhum dado de membro.

/* ================= PARTE 1: novos valores de enum ================= */

alter type public.member_role add value if not exists 'waiter';
alter type public.member_role add value if not exists 'kitchen';
alter type public.member_role add value if not exists 'courier';
alter type public.order_status add value if not exists 'ready';

/* ================= PARTE 2: colunas, tabela e permissoes ================= */

/* ---- 1. tenant_members: convite, status e disponibilidade ---- */

alter table public.tenant_members
  alter column user_id drop not null,
  add column if not exists display_name text,
  add column if not exists invited_email text,
  add column if not exists status text not null default 'active'
    check (status in ('pending', 'active', 'inactive')),
  add column if not exists availability text not null default 'offline'
    check (availability in ('available', 'busy', 'offline')),
  add column if not exists last_assigned_at timestamptz;

-- Um convite por e-mail por restaurante (comparacao sem caixa).
create unique index if not exists tenant_members_tenant_invited_email_uidx
  on public.tenant_members (tenant_id, lower(invited_email))
  where invited_email is not null;
create index if not exists tenant_members_tenant_role_status_idx
  on public.tenant_members (tenant_id, role, status);

comment on column public.tenant_members.invited_email is
  'E-mail convidado pelo dono (0020); ativa ao entrar com o mesmo e-mail.';
comment on column public.tenant_members.availability is
  'Presenca manual (0020): available/busy/offline. Indo levar = busy.';

/* ---- 2. orders: responsavel pela entrega + mesa manual ---- */

alter table public.orders
  add column if not exists assigned_member_id uuid
    references public.tenant_members (id) on delete set null,
  add column if not exists assigned_at timestamptz,
  add column if not exists delivery_started_at timestamptz,
  add column if not exists table_selection text
    check (table_selection is null or table_selection in ('qr', 'manual'));

create index if not exists orders_tenant_assigned_idx
  on public.orders (tenant_id, assigned_member_id, status);

comment on column public.orders.table_selection is
  'qr = mesa validada pelo QR; manual = escolhida pelo cliente, conferir.';

/* ---- 3. operation_settings: configuracao do dono ---- */

create table if not exists public.operation_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  auto_assign boolean not null default true,
  kitchen_flow text not null default 'manual'
    check (kitchen_flow in ('manual', 'auto')),
  max_simultaneous integer not null default 1
    check (max_simultaneous in (1, 2)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists operation_settings_updated_at on public.operation_settings;
create trigger operation_settings_updated_at before update on public.operation_settings
  for each row execute function public.set_updated_at();

alter table public.operation_settings enable row level security;
alter table public.operation_settings force row level security;
drop policy if exists "operation_settings_member_read" on public.operation_settings;
create policy "operation_settings_member_read" on public.operation_settings for select
  using (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "operation_settings_service_role" on public.operation_settings;
create policy "operation_settings_service_role" on public.operation_settings for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

grant select on public.operation_settings to authenticated;
grant select, insert, update, delete on public.operation_settings to service_role;

/* ---- 4. mesas publicas para escolha manual no checkout ---- */

drop policy if exists "tables_menu_anon_read" on public."tables";
create policy "tables_menu_anon_read" on public."tables" for select to anon
  using (
    deleted_at is null
    and exists (
      select 1 from public.tenants t
      where t.id = "tables".tenant_id
        and t.status = 'active'
        and t.deleted_at is null
    )
  );

grant select on public."tables" to anon;

create or replace view public.public_menu_tables
  with (security_invoker = true) as
  select id, tenant_id, number, label
  from public."tables";

grant select on public.public_menu_tables to anon, authenticated;

/* ---- 5. grants service_role que a operacao usa no servidor ---- */
-- tenant_members ja tem policy service_role (0008); faltava o grant.
-- profiles: garantir perfil do funcionario ao ativar o convite.
-- audit_logs/orders ja tem grant+policy (0016/0018).

grant select, insert, update, delete on public.tenant_members to service_role;
grant select, insert, update on public.profiles to service_role;
