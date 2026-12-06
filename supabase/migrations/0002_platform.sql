-- DAYVI FOOD - 0002: plataforma e tenants (Dominio 1, parte 1)
-- Fase 1, secao 3. Convencoes: id uuid, created_at/updated_at, FK com indice,
-- exclusao logica (deleted_at) nas tabelas de negocio.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  global_role global_role not null default 'tenant_user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  slug plan_slug not null unique,
  name text not null,
  price_cents integer not null check (price_cents >= 0),
  -- Limites como dados configuraveis (Fase 1, Apendice A). Mudar um limite
  -- nao exige novo deploy. Valores no seed sao PROPOSTOS (D2).
  limits jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger plans_updated_at before update on public.plans
  for each row execute function public.set_updated_at();

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  status tenant_status not null default 'trial',
  current_plan_id uuid references public.plans (id),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tenants_status_idx on public.tenants (status);
create index tenants_plan_idx on public.tenants (current_plan_id);
create trigger tenants_updated_at before update on public.tenants
  for each row execute function public.set_updated_at();

create table public.tenant_domains (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  domain text not null unique,
  type domain_type not null,
  verified_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tenant_domains_tenant_idx on public.tenant_domains (tenant_id);
create index tenant_domains_domain_idx on public.tenant_domains (domain);
create trigger tenant_domains_updated_at before update on public.tenant_domains
  for each row execute function public.set_updated_at();

create table public.tenant_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role member_role not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);
create index tenant_members_user_idx on public.tenant_members (user_id);
create index tenant_members_tenant_idx on public.tenant_members (tenant_id);
create trigger tenant_members_updated_at before update on public.tenant_members
  for each row execute function public.set_updated_at();
