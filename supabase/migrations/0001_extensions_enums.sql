-- DAYVI FOOD - 0001: extensoes e enums
-- Fase 2. Uma migracao por mudanca; nunca editar o banco pelo painel.
-- Fonte: Fase 1, secao 3 (modelo relacional) e Apendice A (estados).

create extension if not exists "pgcrypto";

do $$ begin
  create type tenant_status as enum ('trial', 'active', 'suspended', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type member_role as enum ('owner', 'manager', 'staff');
exception when duplicate_object then null; end $$;

do $$ begin
  create type global_role as enum ('platform_admin', 'tenant_user');
exception when duplicate_object then null; end $$;

do $$ begin
  create type plan_slug as enum ('start', 'grow', 'pro');
exception when duplicate_object then null; end $$;

do $$ begin
  create type subscription_status as enum (
    'PENDING_PAYMENT', 'ACTIVE', 'PAYMENT_OVERDUE', 'GRACE_PERIOD',
    'SUSPENDED', 'CANCELLED', 'EXPIRED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type domain_type as enum ('subdomain', 'custom', 'alternate');
exception when duplicate_object then null; end $$;

do $$ begin
  create type order_status as enum (
    'received', 'accepted', 'preparing', 'completed', 'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type studio_asset_status as enum ('original', 'treated', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ticket_status as enum ('open', 'in_progress', 'waiting_customer', 'closed');
exception when duplicate_object then null; end $$;

-- Trigger generico de updated_at (toda tabela tem created_at/updated_at).
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
