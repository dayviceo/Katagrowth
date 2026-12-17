-- KataGrowth - 0027: CRM LEVE + CUPONS
-- Origem: mapa 2026-12-17 (docs/mapa-funcionalidades-apis-gratuitas-2026-12-17.md).
-- 1) coupons: cupons editaveis por tenant (% ou valor fixo, minimo de
--    subtotal, validade, limite total e por cliente, ativo/inativo).
--    Codigo unico por tenant (normalizado maiusculo no app e no banco).
-- 2) coupon_redemptions: uso registrado. claim_coupon() reserva o uso
--    de forma TRANSACIONAL (trava a linha do cupom, conta usos
--    confirmados + reservas vivas e insere a reserva) — dois checkouts
--    simultaneos nunca passam do limite. Reserva sem pedido expira em
--    15 min e e limpa na proxima reserva do mesmo cupom.
-- 3) orders: coupon_id/coupon_code (snapshot) + discount_cents.
--    total_cents continua sendo o valor final (subtotal - desconto +
--    taxa): caixa/financeiro/exportacao seguem somando total_cents.
-- 4) crm_settings: limiar "sumido" (dias) + modelo de mensagem
--    WhatsApp editaveis por tenant (interno; menu_options e publico).
-- Anon NUNCA le cupons (codigo nao e enumeravel): validacao/preview
-- passam pelo servidor com service_role. GRANTS completos
-- authenticated/service_role; nada para anon.
-- IDEMPOTENTE. Aplicar ANTES do deploy (codigo le tabelas/colunas novas).

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  code text not null check (code = upper(btrim(code)) and char_length(code) between 3 and 40),
  description text check (description is null or char_length(description) <= 160),
  kind text not null check (kind in ('percent', 'fixed')),
  percent_off integer check (percent_off is null or (percent_off between 1 and 100)),
  amount_cents integer check (amount_cents is null or (amount_cents between 1 and 1000000)),
  min_subtotal_cents integer not null default 0
    check (min_subtotal_cents between 0 and 10000000),
  starts_at timestamptz,
  ends_at timestamptz,
  max_uses integer check (max_uses is null or (max_uses between 1 and 1000000)),
  max_uses_per_customer integer
    check (max_uses_per_customer is null or (max_uses_per_customer between 1 and 1000)),
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'percent' and percent_off is not null and amount_cents is null)
      or (kind = 'fixed' and amount_cents is not null and percent_off is null)),
  check (starts_at is null or ends_at is null or ends_at > starts_at)
);
create unique index if not exists coupons_tenant_code_unique_idx
  on public.coupons (tenant_id, code) where deleted_at is null;
create index if not exists coupons_tenant_active_idx
  on public.coupons (tenant_id, is_active) where deleted_at is null;
drop trigger if exists coupons_updated_at on public.coupons;
create trigger coupons_updated_at before update on public.coupons
  for each row execute function public.set_updated_at();
alter table public.coupons enable row level security;
alter table public.coupons force row level security;
drop policy if exists "coupons_member_all" on public.coupons;
create policy "coupons_member_all" on public.coupons for all
  using (tenant_id in (select public.user_tenant_ids()))
  with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "coupons_service_role" on public.coupons;
create policy "coupons_service_role" on public.coupons for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
grant select, insert, update, delete on public.coupons to authenticated;
grant select, insert, update, delete on public.coupons to service_role;

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  coupon_id uuid not null references public.coupons (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  -- Identidade p/ limite por cliente: 'tel:<digitos>' ou 'nome:<normalizado>'.
  customer_key text not null check (char_length(customer_key) between 1 and 120),
  discount_cents integer not null check (discount_cents between 0 and 10000000),
  status text not null default 'claimed' check (status in ('claimed', 'redeemed')),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);
create unique index if not exists coupon_redemptions_order_unique_idx
  on public.coupon_redemptions (order_id) where order_id is not null;
create index if not exists coupon_redemptions_coupon_idx
  on public.coupon_redemptions (coupon_id, status, created_at);
create index if not exists coupon_redemptions_customer_idx
  on public.coupon_redemptions (coupon_id, customer_key, status);
alter table public.coupon_redemptions enable row level security;
alter table public.coupon_redemptions force row level security;
drop policy if exists "coupon_redemptions_member_read" on public.coupon_redemptions;
create policy "coupon_redemptions_member_read" on public.coupon_redemptions for select
  using (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "coupon_redemptions_service_role" on public.coupon_redemptions;
create policy "coupon_redemptions_service_role" on public.coupon_redemptions for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
grant select on public.coupon_redemptions to authenticated;
grant select, insert, update, delete on public.coupon_redemptions to service_role;

alter table public.orders
  add column if not exists coupon_id uuid
    references public.coupons (id) on delete set null,
  add column if not exists coupon_code text,
  add column if not exists discount_cents integer not null default 0
    check (discount_cents between 0 and 10000000);
comment on column public.orders.discount_cents is
  'Desconto de cupom (0027), calculado no servidor. total = subtotal - desconto + taxa.';

create table if not exists public.crm_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  gone_days integer not null default 30 check (gone_days between 1 and 365),
  whatsapp_template text not null default
    'Olá, {nome}! Sentimos sua falta por aqui. Que tal pedir de novo hoje?'
    check (char_length(whatsapp_template) between 1 and 1000),
  updated_at timestamptz not null default now()
);
drop trigger if exists crm_settings_updated_at on public.crm_settings;
create trigger crm_settings_updated_at before update on public.crm_settings
  for each row execute function public.set_updated_at();
alter table public.crm_settings enable row level security;
alter table public.crm_settings force row level security;
drop policy if exists "crm_settings_member_all" on public.crm_settings;
create policy "crm_settings_member_all" on public.crm_settings for all
  using (tenant_id in (select public.user_tenant_ids()))
  with check (tenant_id in (select public.user_tenant_ids()));
drop policy if exists "crm_settings_service_role" on public.crm_settings;
create policy "crm_settings_service_role" on public.crm_settings for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
grant select, insert, update, delete on public.crm_settings to authenticated;
grant select, insert, update, delete on public.crm_settings to service_role;

-- Reserva transacional do uso do cupom. So service_role executa.
-- Retorna jsonb: {ok:true, redemption_id, coupon_id, code, discount_cents}
-- ou {ok:false, error:'mensagem pt-BR para o cliente'}.
create or replace function public.claim_coupon(
  p_tenant_id uuid,
  p_code text,
  p_customer_key text,
  p_subtotal_cents integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_coupon public.coupons%rowtype;
  v_discount integer;
  v_uses integer;
  v_customer_uses integer;
  v_redemption_id uuid;
begin
  select * into v_coupon
    from public.coupons
   where tenant_id = p_tenant_id
     and code = upper(btrim(p_code))
     and deleted_at is null
   for update;
  if not found or not v_coupon.is_active then
    return jsonb_build_object('ok', false, 'error', 'Cupom inválido ou inativo. Confira o código.');
  end if;
  if v_coupon.starts_at is not null and now() < v_coupon.starts_at then
    return jsonb_build_object('ok', false, 'error', 'Este cupom ainda não começou a valer.');
  end if;
  if v_coupon.ends_at is not null and now() > v_coupon.ends_at then
    return jsonb_build_object('ok', false, 'error', 'Este cupom já venceu.');
  end if;
  if p_subtotal_cents < v_coupon.min_subtotal_cents then
    return jsonb_build_object('ok', false, 'error',
      'Este cupom vale para pedidos a partir de R$ ' ||
      replace(to_char(v_coupon.min_subtotal_cents / 100.0, 'FM999999990.00'), '.', ',') || '.');
  end if;
  -- Limpa reservas expiradas deste cupom (checkout abandonado).
  delete from public.coupon_redemptions
   where coupon_id = v_coupon.id
     and status = 'claimed'
     and created_at < now() - interval '15 minutes';
  if v_coupon.max_uses is not null then
    select count(*) into v_uses
      from public.coupon_redemptions
     where coupon_id = v_coupon.id;
    if v_uses >= v_coupon.max_uses then
      return jsonb_build_object('ok', false, 'error', 'Este cupom já atingiu o limite de usos.');
    end if;
  end if;
  if v_coupon.max_uses_per_customer is not null then
    if p_customer_key is null or btrim(p_customer_key) = '' then
      return jsonb_build_object('ok', false, 'error',
        'Informe seu nome e telefone para usar este cupom.');
    end if;
    select count(*) into v_customer_uses
      from public.coupon_redemptions
     where coupon_id = v_coupon.id and customer_key = p_customer_key;
    if v_customer_uses >= v_coupon.max_uses_per_customer then
      return jsonb_build_object('ok', false, 'error',
        'Você já usou este cupom o número máximo de vezes.');
    end if;
  end if;
  if v_coupon.kind = 'percent' then
    v_discount := floor(p_subtotal_cents * v_coupon.percent_off / 100.0)::integer;
  else
    v_discount := least(v_coupon.amount_cents, p_subtotal_cents);
  end if;
  v_discount := least(v_discount, p_subtotal_cents);
  insert into public.coupon_redemptions
    (tenant_id, coupon_id, customer_key, discount_cents, status)
  values
    (p_tenant_id, v_coupon.id, coalesce(nullif(btrim(p_customer_key), ''), 'anon'),
     v_discount, 'claimed')
  returning id into v_redemption_id;
  return jsonb_build_object(
    'ok', true,
    'redemption_id', v_redemption_id,
    'coupon_id', v_coupon.id,
    'code', v_coupon.code,
    'discount_cents', v_discount
  );
end;
$$;
revoke all on function public.claim_coupon(uuid, text, text, integer) from public;
revoke all on function public.claim_coupon(uuid, text, text, integer) from anon;
revoke all on function public.claim_coupon(uuid, text, text, integer) from authenticated;
grant execute on function public.claim_coupon(uuid, text, text, integer) to service_role;
