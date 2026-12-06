-- DAYVI FOOD - 0004: personalizacao (Dominio 2)
-- Fase 1, secao 3 e secao 9. Personalizacao por dados, nunca por copia:
-- logo/cores/tipografia/template sao registros, nao novas versoes do codigo.

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug in ('minimal', 'premium', 'fast_food', 'natural')),
  name text not null,
  base_config jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger templates_updated_at before update on public.templates
  for each row execute function public.set_updated_at();

create table public.tenant_branding (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references public.tenants (id) on delete cascade,
  template_id uuid references public.templates (id),
  logo_path text,
  banner_path text,
  primary_color text,
  secondary_color text,
  typography text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger tenant_branding_updated_at before update on public.tenant_branding
  for each row execute function public.set_updated_at();

create table public.tenant_settings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references public.tenants (id) on delete cascade,
  opening_hours jsonb not null default '{}'::jsonb,
  external_links jsonb not null default '{}'::jsonb,
  contacts jsonb not null default '{}'::jsonb,
  menu_options jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger tenant_settings_updated_at before update on public.tenant_settings
  for each row execute function public.set_updated_at();
