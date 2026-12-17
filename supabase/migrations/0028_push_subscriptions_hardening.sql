-- KataGrowth - 0028: endurecimento de push_subscriptions (app fechado)
--
-- Contexto: a 0021 criou push_subscriptions com RLS apenas por
-- user_id = auth.uid(). Isso permitia, via cliente autenticado, gravar
-- uma assinatura apontando para member_id/tenant_id de outra pessoa
-- (o aparelho receberia avisos do membro alheio). O codigo agora grava
-- somente pela rota autenticada /api/manager/push (service_role apos
-- derivar tenant/membro/papel da sessao); esta migration fecha a porta
-- tambem no banco e adiciona os indices das consultas de envio.
--
-- IDEMPOTENTE. O codigo NAO depende desta migration (tolerante a
-- ausencia); aplicar depois do deploy, no SQL Editor do projeto
-- katagrowth-food. Nenhum dado e apagado.

/* ---- 1. Indices das consultas de envio (por membro e por tenant) ---- */

create index if not exists push_subscriptions_member_idx
  on public.push_subscriptions (member_id);
create index if not exists push_subscriptions_tenant_member_idx
  on public.push_subscriptions (tenant_id, member_id);

/* ---- 2. Formato minimo da assinatura (endpoint https, chaves) ---- */
/* NOT VALID: vale para linhas novas sem travar a migration se existir
 * alguma linha antiga fora do formato; ela expira no primeiro 404/410. */

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'push_subscriptions_endpoint_https'
  ) then
    alter table public.push_subscriptions
      add constraint push_subscriptions_endpoint_https
      check (endpoint like 'https://%' or endpoint like 'http://localhost%')
      not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'push_subscriptions_keys_shape'
  ) then
    alter table public.push_subscriptions
      add constraint push_subscriptions_keys_shape
      check (
        char_length(p256dh) between 80 and 120
        and char_length(auth_key) between 20 and 30
      )
      not valid;
  end if;
end $$;

/* ---- 3. RLS: assinatura so do proprio membro/tenant ---- */
/* Alem de user_id = auth.uid(), member_id precisa ser um vinculo do
 * proprio usuario e tenant_id precisa ser o tenant desse vinculo.
 * Linhas legadas sem member_id continuam legiveis/apagaveis pelo dono. */

drop policy if exists "push_subscriptions_own" on public.push_subscriptions;
create policy "push_subscriptions_own" on public.push_subscriptions for all
  using (
    user_id = auth.uid()
    and (
      member_id is null
      or member_id in (select id from public.tenant_members where user_id = auth.uid())
    )
  )
  with check (
    user_id = auth.uid()
    and member_id in (select id from public.tenant_members where user_id = auth.uid())
    and (
      tenant_id is null
      or tenant_id in (
        select tenant_id from public.tenant_members
        where id = push_subscriptions.member_id and user_id = auth.uid()
      )
    )
  );

comment on table public.push_subscriptions is
  'Web Push por aparelho (endpoint unico) ligado a membro/tenant; papel lido de tenant_members na hora do envio. Escrita pelo servidor (rota /api/manager/push); RLS 0028 exige vinculo proprio.';
