-- DAYVI FOOD - 0003: assinaturas, billing, CRM e auditoria (Dominio 1, parte 2)
-- Fase 1, secao 3 e Apendice A. Pagamento so existe apos webhook validado
-- (regra 17); billing_events garante idempotencia por provider+event_id.

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  plan_id uuid not null references public.plans (id),
  status subscription_status not null default 'PENDING_PAYMENT',
  starts_at timestamptz,
  next_billing_at timestamptz,
  external_id text, -- id da assinatura no Asaas (Fase 8)
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_tenant_idx on public.subscriptions (tenant_id);
create index subscriptions_status_idx on public.subscriptions (status);
create index subscriptions_external_idx on public.subscriptions (external_id);
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

create table public.billing_events (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  provider text not null default 'asaas',
  external_event_id text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, external_event_id) -- idempotencia do webhook
);
create index billing_events_subscription_idx on public.billing_events (subscription_id);
create trigger billing_events_updated_at before update on public.billing_events
  for each row execute function public.set_updated_at();

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants (id) on delete set null,
  name text not null,
  contact text not null,
  source text,
  stage text not null default 'new',
  next_action text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_tenant_idx on public.leads (tenant_id);
create index leads_stage_idx on public.leads (stage);
create trigger leads_updated_at before update on public.leads
  for each row execute function public.set_updated_at();

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  subject text not null,
  message text not null,
  status ticket_status not null default 'open',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_tenant_idx on public.support_tickets (tenant_id);
create index support_tickets_status_idx on public.support_tickets (status);
create trigger support_tickets_updated_at before update on public.support_tickets
  for each row execute function public.set_updated_at();

-- audit_logs: somente leitura para a aplicacao (insert via service_role, Fase 10).
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  tenant_id uuid references public.tenants (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index audit_logs_tenant_idx on public.audit_logs (tenant_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id);
create index audit_logs_created_idx on public.audit_logs (created_at);

create table public.domain_events (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  tenant_id uuid references public.tenants (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  delivery_status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index domain_events_tenant_idx on public.domain_events (tenant_id);
create index domain_events_type_idx on public.domain_events (type);
create trigger domain_events_updated_at before update on public.domain_events
  for each row execute function public.set_updated_at();
