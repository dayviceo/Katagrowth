# Suite de isolamento - DAYVI FOOD (Fase 1, secao 4, camada 3)

## O que roda localmente (sem Supabase) - `npm run test:isolation`

- `tenant-resolution.test.ts`: parsing do Host / subdominio (katagrowth.com.br).
- `subscription.test.ts`: maquina de estados + constantes D3.
- `plan-limits.test.ts`: limites propostos + checagem de limite.
- `sql-static.test.ts`: leitura estatica das migracoes - toda tabela privada
  tem `tenant_id`, RLS + FORCE em todas, visoes publicas sem campos internos,
  seed so com planos/templates, nenhum segredo no `.env.example` nem
  `service_role` em codigo cliente.

## O que NAO roda localmente - `live.test.ts`

`live.test.ts` e a suite A/B contra um banco Supabase real: cria dois tenants
(A e B), tenta com o usuario de A ler/editar/excluir cada recurso de B (via
API e via consulta direta) e espera zero linhas, alem do teste de dominio
cruzado e do teste de vazamento da visao publica.

Ele fica em `describe.skipIf` sem `SUPABASE_URL`, `SUPABASE_ANON_KEY` e
`SUPABASE_SERVICE_ROLE_KEY` definidos. Rodar:

```bash
SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run test:isolation
```

Estado nesta entrega: SKIPPED localmente (sem projeto Supabase). A suite
NAO esta verde contra um banco ao vivo - esse e o proximo passo.
