-- KataGrowth - 0021: convite com link, contas e alerta de operacao
-- Origem: relato/video do Dayvidson em 2026-12-16 02:28 -03 (cadastrou
-- a si mesmo como garcom, nenhum e-mail chegou, erro generico ao criar
-- conta). Visao: convite por link (WhatsApp/e-mail), login Google,
-- cliente convidado ou conta, escala + avisos no app, alerta tela
-- cheia ate aceitar/recusar.
--
-- IDEMPOTENTE. Aplicar inteira no SQL Editor (projeto katagrowth-food)
-- depois do deploy; o codigo tolera a ausencia onde razoavel (convite
-- por link, escala, avisos e aceite/recusa exigem esta migration).
-- Nenhum grant anon novo: token de convite so e lido no servidor com
-- service_role apos hash; avisos/push/perfil de cliente sao do proprio
-- usuario (RLS) + service_role.

/* ---- 1. tenant_members: telefone, token de convite e escala ---- */

alter table public.tenant_members
  add column if not exists phone text,
  add column if not exists invite_token_hash text,
  add column if not exists invite_expires_at timestamptz,
  add column if not exists invite_used_at timestamptz,
  add column if not exists schedule jsonb not null default '[]'::jsonb;

create unique index if not exists tenant_members_invite_token_hash_uidx
  on public.tenant_members (invite_token_hash)
  where invite_token_hash is not null;

comment on column public.tenant_members.invite_token_hash is
  'SHA-256 (hex) do token do link /convite/[token] (0021). Token puro nunca e gravado.';
comment on column public.tenant_members.schedule is
  'Escala simples (0021): [{weekday:0-6,start:"HH:MM",end:"HH:MM"}].';

/* ---- 2. operation_settings: tempo para aceitar a atribuicao ---- */

alter table public.operation_settings
  add column if not exists accept_timeout_seconds integer not null default 60
    check (accept_timeout_seconds between 15 and 600);

comment on column public.operation_settings.accept_timeout_seconds is
  'Segundos para garcom/entregador aceitar antes de reatribuir (0021).';

/* ---- 3. orders: aceite/recusa da atribuicao ---- */

alter table public.orders
  add column if not exists assignment_state text
    check (assignment_state is null or assignment_state in ('awaiting_accept', 'accepted')),
  add column if not exists assignment_deadline_at timestamptz,
  add column if not exists assignment_declined_member_ids uuid[] not null default '{}';

comment on column public.orders.assignment_state is
  'awaiting_accept = apitando na tela ate aceitar/recusar/vencer (0021).';
comment on column public.orders.assignment_declined_member_ids is
  'Quem recusou ou deixou vencer este pedido; nao recebe de novo (0021).';

/* ---- 4. notifications: central de avisos dentro do app ---- */

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants (id) on delete cascade,
  member_id uuid references public.tenant_members (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_member_idx
  on public.notifications (member_id, created_at desc);
create index if not exists notifications_user_idx
  on public.notifications (user_id, created_at desc);
create unique index if not exists notifications_dedupe_uidx
  on public.notifications (dedupe_key)
  where dedupe_key is not null;

alter table public.notifications enable row level security;
alter table public.notifications force row level security;
drop policy if exists "notifications_own_read" on public.notifications;
create policy "notifications_own_read" on public.notifications for select
  using (
    user_id = auth.uid()
    or member_id in (select id from public.tenant_members where user_id = auth.uid())
  );
drop policy if exists "notifications_own_update" on public.notifications;
create policy "notifications_own_update" on public.notifications for update
  using (
    user_id = auth.uid()
    or member_id in (select id from public.tenant_members where user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    or member_id in (select id from public.tenant_members where user_id = auth.uid())
  );
drop policy if exists "notifications_service_role" on public.notifications;
create policy "notifications_service_role" on public.notifications for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

grant select, update on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;

/* ---- 5. push_subscriptions: Web Push (PWA), preparado ---- */

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants (id) on delete cascade,
  member_id uuid references public.tenant_members (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists push_subscriptions_updated_at on public.push_subscriptions;
create trigger push_subscriptions_updated_at before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;
alter table public.push_subscriptions force row level security;
drop policy if exists "push_subscriptions_own" on public.push_subscriptions;
create policy "push_subscriptions_own" on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "push_subscriptions_service_role" on public.push_subscriptions;
create policy "push_subscriptions_service_role" on public.push_subscriptions for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;

/* ---- 6. customer_profiles: conta opcional do cliente ---- */

create table if not exists public.customer_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text,
  phone text,
  address text,
  reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists customer_profiles_updated_at on public.customer_profiles;
create trigger customer_profiles_updated_at before update on public.customer_profiles
  for each row execute function public.set_updated_at();

alter table public.customer_profiles enable row level security;
alter table public.customer_profiles force row level security;
drop policy if exists "customer_profiles_own" on public.customer_profiles;
create policy "customer_profiles_own" on public.customer_profiles for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "customer_profiles_service_role" on public.customer_profiles;
create policy "customer_profiles_service_role" on public.customer_profiles for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

grant select, insert, update, delete on public.customer_profiles to authenticated;
grant select, insert, update, delete on public.customer_profiles to service_role;
