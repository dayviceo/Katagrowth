# Politicas RLS - DAYVI FOOD (Fase 2)

Fonte: Fase 1, secao 4. A implementacao vive em
`supabase/migrations/0008_rls.sql` (a migracao e a fonte da verdade; este
ficheiro e documentacao).

## Regra padrao (tabelas com tenant_id)

Linha visivel/editavel apenas se `tenant_id` estiver entre os tenants do
usuario autenticado em `tenant_members`:

```sql
tenant_id IN (SELECT public.user_tenant_ids())
-- user_tenant_ids(): security definer, le tenant_members por auth.uid()
```

## Excecoes

| Tabela | Regra |
|---|---|
| `tenants` | Membro le so os seus tenants; admin le todos; escrita via service_role |
| `tenant_members` | Leitura propria / mesmo tenant / admin; escrita via service_role (convites na Fase 3) |
| `profiles` | Proprio perfil; admin le todos |
| `plans`, `templates` | Leitura para autenticados; escrita so admin |
| `leads` | `tenant_id` pode ser nulo (lead sem tenant): membro so ve leads do seu tenant; admin ve todos |
| `audit_logs`, `domain_events`, `billing_events` | Alem da regra padrao, politica `service_role` (o servidor precisa gravar; FORCE RLS tambem vale para service_role) |
| Visoes `public_menu_*` | So tenant ativo + categorias ativas + campos publicos; `security_invoker = true` |

## O que NAO fazer

- Nunca confiar em `tenant_id` enviado pelo cliente: o valido vem da
  sessao e do dominio resolvido (middleware + backend).
- Nunca usar a service_role no navegador.
- Toda tabela nova com `tenant_id` precisa entrar na checklist: RLS +
  FORCE + politica padrao + teste de vazamento em `tests/isolation/`.
