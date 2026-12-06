-- DAYVI FOOD - 0012: politica service_role para escrita de leads (Fase 3)
-- Motivo: a 0008 criou para leads apenas a politica de tenant (tenant_id
-- em user_tenant_ids) e a leitura de admin (admin_read). Nenhuma politica
-- permite INSERT/UPDATE/DELETE em leads - nem para o service_role, que
-- com FORCE RLS tambem precisa de politica explicita. Sem esta migration,
-- as server actions do DAYVI MASTER (criar lead / mudar estagio) falham
-- com erro de RLS no banco ao vivo.
-- Nao altera nenhuma tabela nem nenhuma politica existente; adiciona
-- apenas a politica de service_role, no mesmo padrao de audit_logs,
-- domain_events e billing_events em 0008.
-- APLICAR NO BANCO AO VIVO antes de usar o CRM de leads.

drop policy if exists "leads_service_role" on public.leads;
create policy "leads_service_role" on public.leads for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
