# DAYVI FOOD — Fase 2: Banco de dados e autenticacao
## Relatorio de abertura (formato da secao 16 do prompt mestre)

**Data:** 2026-12-05 | **Escopo:** scaffold local + SQL apenas | **Versao:** 0.2.0
**Decisoes aplicadas:** D1 (testar Cloudflare primeiro, fallback Vercel Pro),
D2 (Start R$49 / Grow R$99 / Pro R$199), D3 (sem trial; 5 dias tolerancia +
10 dias grace), D4 (katagrowth.com.br). D5 (Asaas) pendente, Fase 8.

## 1. O que foi implementado

- **Scaffold Next.js 14.2.35 + TypeScript + Tailwind 3** (App Router), estrutura
  de pastas exatamente como a Fase 1, secao 5: `src/app`, `src/modules/{tenancy,
  billing, catalog, branding, orders, studio, support, analytics}`,
  `src/components/ui`, `src/lib/{supabase,auth,plans,events}`, `middleware.ts`.
- **Rotas placeholder honestas** (sem botoes sem funcao, sem dados ficticios):
  `/` (pagina neutra da plataforma), `/master`, `/manager`, `/menu/[domain]`.
  Webhooks Asaas/Make existem como rota e respondem **501 not_implemented**
  ate as Fases 8/10 — nunca simulam confirmacao de pagamento.
- **Middleware de tenant**: parsing do Host (`restaurante.katagrowth.com.br`
  -> slug) com headers `x-tenant-slug` / `x-tenant-domain`. **Limitacao:**
  sem projeto Supabase, ele nao consulta `tenant_domains` ainda (ver secao 3).
- **SQL versionado — 11 migracoes, 27 tabelas** (Fase 1, secao 3):
  0001 enums/triggers, 0002 plataforma e tenants, 0003 assinaturas/billing/CRM/
  auditoria, 0004 personalizacao, 0005 catalogo/mesas/QR, 0006 pedidos/studio,
  0007 visoes publicas do Menu, 0008 RLS, 0009 reparo de tabelas em falta,
  0010 alinhamento de colunas do menu, 0011 `tenant_id` em `billing_events`.
  Toda tabela privada tem `tenant_id uuid NOT NULL` (exceto `tenants`, a entidade-raiz), `id uuid`,
  `created_at/updated_at`, FKs com indices e `deleted_at` nas tabelas de
  negocio. Preco congelado em `order_items.unit_price_cents` e
  `order_item_addons.price_cents`.
- **RLS (Fase 1, secao 4)**: `ENABLE + FORCE ROW LEVEL SECURITY` em todas as
  tabelas privadas; politica padrao `tenant_id IN (SELECT user_tenant_ids())`;
  politicas separadas para `platform_admin` (so leitura, auditada) e para
  `service_role` onde o servidor precisa escrever (`audit_logs`,
  `domain_events`, `billing_events`); `plans`/`templates` legiveis por
  autenticados e gravaveis so por admin. Visoes `public_menu_*` com
  `security_invoker = true`, expondo so tenant ativo + categorias ativas +
  campos publicos. Documentado em `supabase/policies/README.md`.
- **Seed honesto**: apenas os 3 planos (D2) e os 4 templates
  (minimal, premium, fast_food, natural). Limites numericos sao **PROPOSTOS**
  (Start 30 produtos, Grow 100, Pro 500, etc.) e vivem como dados em
  `plans.limits` — nao sao fatos de negocio confirmados.
- **Validacao backend (Zod)**: schemas em `tenancy`, `catalog` e `billing`
  (preco em centavos, `tenant_id` uuid, estados da assinatura, idempotencia
  de webhook por provider + event_id externo).
- **Maquina de estados da assinatura** em codigo (`src/lib/plans/subscription.ts`):
  PENDING_PAYMENT -> ACTIVE -> PAYMENT_OVERDUE -> GRACE_PERIOD -> SUSPENDED ->
  EXPIRED/CANCELLED, com TOLERANCE_DAYS=5, GRACE_DAYS=10, FREE_TRIAL_DAYS=0 (D3).
- **`.env.example`**: so nomes de variaveis, nenhum valor e nenhum segredo.
  `service_role` so existe em `src/lib/supabase/server.ts` (server-only);
  o cliente de navegador usa apenas a anon key.

## 2. O que funciona (verificado localmente)

- `npm run typecheck` — **passou** (`tsc --noEmit`, sem erros).
- `npm run build` — **passou** (Next.js 14.2.35, 7 rotas: `/`, `/master`,
  `/manager`, `/menu/[domain]`, 2 webhooks dinamicos).
- `npm run test:isolation` — **18 testes passaram, 3 skipped** (ver secao 6).
- Smoke test do servidor de producao local (`next start`, porta 3100):
  `/` 200, `/master` 200, `/manager` 200, `/menu/restaurante` com
  `Host: restaurante.katagrowth.com.br` 200 exibindo o slug resolvido pelo
  middleware, `POST /api/webhooks/asaas` **501** (como projetado).
- Grep por segredos no repo: nenhum valor real, nenhuma chave, nenhum
  `service_role` em codigo cliente.

## 3. O que NAO funciona ainda (honesto)

- **Nao existe projeto Supabase.** As migracoes e o RLS **nao foram aplicados
  a nenhum banco ao vivo** e a suite de isolamento **nao esta verde contra um
  banco real** — o criterio de aceite da Fase 2 ainda nao esta cumprido.
  `tests/isolation/live.test.ts` esta em `skip` por falta de credenciais.
- **Sintaxe SQL nao validada por um Postgres ao vivo**: nao ha `psql`,
  Postgres ou Docker nesta maquina; a validacao foi estatica (testes em
  `sql-static.test.ts`). Um erro de sintaxe so aparecera ao aplicar as
  migracoes — o proximo passo inclui esse teste.
- **Login Master/Manager nao funciona**: Auth do Supabase, vinculo
  `tenant_members` e bloqueio de tenant suspenso no middleware dependem do
  projeto Supabase (proximo passo).
- **Sem deploy, sem repo GitHub, sem Asaas/Make.** Cloudflare Pages/Workers
  ainda nao foi testado com o adaptador `@cloudflare/next-on-pages` (D1).
- **Limites numericos dos planos sao proposta**, nao decisao de negocio.

## 4. Arquivos criados/alterados

74 ficheiros em `~/workspace/dayvi-food/` (excluindo `node_modules/` e
`.next/`). Principais: `package.json`, `tsconfig.json`, `tailwind.config.ts`,
`next.config.mjs`, `middleware.ts`, `.env.example`, `README.md`,
`src/app/**` (8 ficheiros), `src/lib/**` (9), `src/modules/**` (26, 8 modulos
x types/schemas/service), `src/components/ui/**` (3),
`supabase/migrations/0001-0008.sql`, `supabase/policies/*`,
`supabase/seed/001_plans_templates.sql`, `tests/isolation/*` (5 testes +
README), `docs/fase-2-relatorio-abertura.md`, `docs/architecture/decisoes.md`,
`docs/integrations/README.md`. Nenhum ficheiro fora de `dayvi-food/` foi
alterado, exceto a memoria do projeto (decisoes D1-D4).

## 5. Dependencias externas

- npm: `next@14.2.35`, `react@18`, `@supabase/ssr`, `@supabase/supabase-js`,
  `zod`, `tailwindcss@3`, `typescript@5`, `vitest@2` — 154 pacotes instalados
  localmente, sem conta e sem custo. **Nenhuma conta/servico em nuvem foi
  criado.**

## 6. Testes executados (saida real)

```
npm run typecheck        -> tsc --noEmit, sem erros
npm run build            -> Compiled successfully; 7 rotas; First Load JS 87.4 kB
npm run test:isolation   -> Test Files 4 passed | 1 skipped (5)
                            Tests 18 passed | 3 skipped (21)
Smoke test (next start)  -> / 200, /master 200, /manager 200,
                            /menu/restaurante (Host subdominio) 200,
                            POST /api/webhooks/asaas 501
```

Os 3 skipped sao os testes ao vivo (`live.test.ts`): dois tenants A/B,
tentativa de ler/editar/excluir recursos de B com o usuario de A, dominio
cruzado e vazamento da visao publica. So rodam com `SUPABASE_URL`,
`SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`.

## 7. Erros encontrados (e corrigidos)

1. `next.config.ts` nao e suportado pelo Next 14 — erro de build. Corrigido:
   substituido por `next.config.mjs` (mesmo conteudo).
2. Teste estatico falhava em `tenants` (sem `tenant_id`): erro do teste, nao
   do SQL — `tenants` e a entidade-raiz. Corrigido no teste, com comentario.
3. Teste estatico falhava em `.env.example` com valor `katagrowth.com.br`:
   `.env.example` agora tem o campo vazio; o dominio padrao vive no codigo
   (`src/lib/tenancy/resolve-tenant.ts` e `src/lib/env.ts`).
4. Regex do teste para a tabela `"tables"` (citada): `\b` apos aspas nao
   casa. Corrigido no teste. Apos as correcoes: 18/18 passaram.

## 8. Proximas etapas (ordem)

1. **Criar o projeto Supabase** (conta do usuario, plano Free) e o repositorio
   privado no GitHub — nenhum dos dois existe ainda. Isto requer acao do
   usuario (ou autorizacao expressa para criar com as credenciais dele).
2. **Aplicar as migracoes ao projeto** (exato proximo passo):
   ```bash
   cd ~/workspace/dayvi-food
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push
   # ou, sem CLI: cole cada ficheiro 0001-0008 em ordem no SQL Editor do Supabase
   psql "$DATABASE_URL" -f supabase/seed/001_plans_templates.sql
   ```
   Se algum erro de sintaxe aparecer, ele sera corrigido na migracao
   correspondente (nunca no painel) e o relatorio atualizado.
3. **Rodar a suite ao vivo** e exigir verde antes de qualquer release:
   ```bash
   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run test:isolation
   ```
4. **Ligar Auth**: criar o primeiro `platform_admin` e um tenant de teste,
   validar login Master/Manager e o bloqueio de tenant suspenso no middleware.
5. **Validar D1**: testar o adaptador Cloudflare (`@cloudflare/next-on-pages`)
   com este scaffold; fallback Vercel Pro somente se houver limitacao real.
6. So entao, com o aceite desta Fase 2, comecar a **Fase 3 (DAYVI MASTER)**.

## 9. Reparo 0009 — tabelas ausentes no Supabase (2026-12-05)

**O que falhou:** o projeto Supabase `katagrowth-food` (ref
`qktujtlbbrzovkqmoytv`, regiao sa-east-1) foi criado e as migracoes 0001-0005
foram rodadas via SQL Editor, reportando sucesso. A 0006 falhou com
`ERROR 42P01 relation "public.tables" does not exist`, entao 0006/0007/0008
e o seed nao foram rodados. O diagnostico
(`information_schema.tables`, schema `public`) mostrou apenas **17 tabelas**
e `plans` com 0 linhas.

**Tabelas ausentes:** 6 de 0005 (`product_images`, `addon_groups`,
`addon_options`, `product_addon_groups`, `"tables"`, `qr_codes`) e todas as
5 de 0006 (`orders`, `order_items`, `order_item_addons`,
`order_status_history`, `studio_assets`). Ou seja, 0005 tambem nao foi
aplicada por completo apesar do "sucesso" reportado — o SQL Editor nao
garante atomicidade por ficheiro; cada statement roda e falha
independentemente.

**O que a 0009 faz:** `supabase/migrations/0009_repair_missing_tables.sql`
recria exatamente as 11 tabelas ausentes, com as mesmas definicoes de
0005/0006 (colunas, tipos, defaults, checks, FKs, uniques), de forma
idempotente (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`,
`DROP TRIGGER IF EXISTS` + `CREATE TRIGGER` com `public.set_updated_at()`).
Nao recria, altera ou remove nenhuma tabela existente. Validacao estatica:
as 11 definicoes sao byte-identicas as originais (normalizado), todos os
indices e triggers conferem (excecao intencional: `order_status_history`
nao tem trigger `updated_at` no original, e a 0009 replica isso), todas as
FKs apontam para tabelas existentes em 0001-0005 ou na propria 0009,
parenteses balanceados. **Nao foi rodada contra o banco ao vivo** (sem
credenciais aqui).

**Dependencias de 0007/0008 verificadas:** 0007 so usa `tenants`,
`tenant_domains`, `categories` e `products` (ja existem) e cria as proprias
3 visoes; 0008 usa apenas tabelas que existem apos a 0009. Nenhum problema
de dependencia — nenhuma alteracao em 0007/0008 foi necessaria.

**Orfa:** `product_options` existe no banco mas nao aparece em nenhuma
migracao nem no codigo. A 0009 nao a toca (nem usa, nem remove). Investigar
depois, antes de qualquer uso.

**Proximo passo (navegador, nesta ordem):** rodar **0009** no SQL Editor do
projeto `katagrowth-food`; depois **0007**, **0008** e o seed
`001_plans_templates.sql`. **Nao rodar 0006 novamente** — a 0009 ja cria
as tabelas dele. Depois, re-rodar o diagnostico e confirmar 28 tabelas
(17 + 11) e `plans` com 3 linhas.

## 10. Reparo 0010 — colunas do menu ausentes no Supabase (2026-12-05)

**O que aconteceu:** a 0009 rodou com sucesso no projeto `katagrowth-food`,
mas a **0007 falhou** com `ERROR 42703 column c.sort_order does not exist`.
Diagnostico (`information_schema.columns`, somente leitura): `categories`
tem `position` (sem `sort_order`) e `products` tem `image_path` /
`is_active` (sem `sort_order` e sem `is_featured`); `tenants` e
`tenant_domains` conferem com o repo; 0 visoes existem no schema public.

**Causa:** o banco ao vivo diverge do repo 0005 nas colunas de ordenacao /
destaque do menu — as tabelas foram criadas com outros nomes de coluna
(`position` em vez de `sort_order`, `is_active` em vez de `is_available`
como flag extra em produtos). A 0007 usa `categories.sort_order`,
`products.sort_order` e `products.is_featured`, por isso falhou.

**O que a 0010 faz:** `supabase/migrations/0010_align_menu_columns.sql`
adiciona `categories.sort_order`, `products.sort_order` e
`products.is_featured` com `ADD COLUMN IF NOT EXISTS`, e copia
`position -> sort_order` (so onde `sort_order` ainda e 0) dentro de um
bloco DO guardado por `information_schema` + SQL dinamico — por isso o
ficheiro tambem funciona num banco novo construido a partir do repo, onde
`position` nao existe. **Nao remove nem renomeia nada** (`position`,
`image_path` e `is_active` ficam como estao); nao toca em
`product_options` (orfa, ausente do repo — nao usar, nao remover).
Validacao estatica: 13 checagens passaram (parenteses, sem DROP/RENAME/
DELETE, so `categories`/`products` alteradas, todas as colunas de 0007
cobertas apos a 0010); `vitest run tests/isolation/sql-static.test.ts`
7/7 passaram. **Nao foi rodada contra o banco ao vivo** (sem credenciais
aqui).

**Outros desajustes encontrados (nao corrigidos na 0010 — ver abaixo):**
1. **0008 vai falhar em `billing_events`:** a politica
   `billing_events_tenant_access` usa `tenant_id`, mas a tabela
   `billing_events` (0003) **nao tem coluna `tenant_id`** (so
   `subscription_id`). Ao rodar 0008, essa policy dara ERROR 42703. A
   suite estatica nao detecta isso (o regex de `tenant_id` atravessa
   tabelas). Correcao necessaria antes de rodar 0008: ou adicionar
   `tenant_id` a `billing_events`, ou reescrever a policy derivando o
   tenant via `subscriptions` — a decidir numa 0011 / ajuste de 0008.
2. **Visoes publicas e RLS anonimo:** as visoes `public_menu_*` sao
   `security_invoker = true` e a 0008 nao cria nenhuma policy de leitura
   anonima em `categories`/`products` — com RLS forcado, um consumidor
   anonimo vera **0 linhas** no Menu. Antes de a Fase 5 depender do Menu,
   e preciso uma policy anonima restrita (so tenant ativo + categoria
   ativa) ou uma visao `security_definer` — decisao de seguranca pendente,
   fora do escopo da 0010.
3. **Seed confere:** `plans(slug, name, price_cents, limits)` e
   `templates(slug, name, base_config)` batem com 0002/0004; slugs
   `start/grow/pro` batem com o enum `plan_slug` de 0001; nenhuma outra
   coluna de 0007/0008 diverge do diagnostico.

**Proximo passo (navegador, nesta ordem — atualizado pela 0011):** rodar
**0010**, depois **0011**, **0007**, **0008** e o seed
`001_plans_templates.sql`. **Nao rodar 0006 novamente.** Depois, re-rodar o
diagnostico e confirmar as 3 colunas novas, `billing_events.tenant_id` e
as 3 visoes `public_menu_*`.

## 11. Reparo 0011 — `tenant_id` em falta em `billing_events` (bloqueador da 0008) (2026-12-05)

**O que aconteceu:** na verificacao sistematica de todas as policies da
0008 contra as suas tabelas antes de rodar a 0008, encontrou-se **um unico
desajuste bloqueador**: a policy `billing_events_tenant_access` usa
`tenant_id`, mas a tabela `billing_events` (criada pela 0003) **nao tem
coluna `tenant_id`** — so `subscription_id`. Criar essa policy daria
`ERROR 42703`. Todas as outras policies da 0008 conferem com as suas
tabelas. A causa e a 0003 ter sido escrita sem `tenant_id` em
`billing_events`, contra a regra de design da Fase 1 (toda tabela privada
tem `tenant_id`).

**O que a 0011 faz:** `supabase/migrations/0011_billing_events_tenant_id.sql`
adiciona `tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE`
com `ADD COLUMN IF NOT EXISTS`; faz backfill de `tenant_id` a partir de
`subscriptions` (onde `tenant_id` ja e NOT NULL) so nas linhas com
`tenant_id IS NULL`; torna a coluna `NOT NULL` apenas quando nenhum NULL
resta (bloco DO com contagem — se algum NULL restasse, a coluna ficaria
nullable e o problema apareceria no diagnostico em vez de a migracao
falhar a meio); e cria o indice `billing_events_tenant_idx` com
`CREATE INDEX IF NOT EXISTS`. **Nao remove nem renomeia nada**; nao toca
em `product_options` (orfa, ausente do repo — nao usar, nao remover).
`billing_events` tem 0 linhas no banco ao vivo, por isso o backfill e
trivial, mas o ficheiro funciona tambem com linhas existentes e num banco
novo construido a partir do repo (0003 e depois 0011); rodar duas vezes e
no-op. Validacao estatica: 7 checagens passaram (sem DELETE/DROP/RENAME,
so `billing_events` alterada, backfill via `subscriptions`, marcadores de
idempotencia) e `vitest run tests/isolation/sql-static.test.ts` 7/7
passaram. **Nao foi rodada contra o banco ao vivo** (sem credenciais
aqui).

**Nota de design para a Fase 5 (nao corrigir agora — nao mexer em
0007/0008 por isto):** as visoes `public_menu_*` sao
`security_invoker = true` e a 0008 nao cria nenhuma policy de leitura
anonima em `categories`/`products` — com RLS forcado, um consumidor
anonimo do Menu veria **0 linhas**. Antes de a Fase 5 depender do Menu,
decidir: policy anonima restrita (so tenant ativo + categoria ativa) ou
visao `security_definer`. E uma decisao de seguranca da Fase 5, nao um
bloqueador da Fase 2.
