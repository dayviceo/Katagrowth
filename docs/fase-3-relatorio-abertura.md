# DAYVI FOOD — Fase 3: DAYVI MASTER (operador da plataforma)
## Relatorio de abertura (formato da secao 16 do prompt mestre)

**Data:** 2026-12-05 | **Escopo:** DAYVI MASTER local + SQL (migration 0012) | **Versao:** 0.3.0
**Decisoes aplicadas:** D1 (testar Cloudflare primeiro, fallback Vercel Pro),
D2 (Start R$49 / Grow R$99 / Pro R$199), D3 (sem trial; 5 dias tolerancia +
10 dias grace), D4 (katagrowth.com.br). D5 (Asaas) pendente, Fase 8.
**Aprovacao anterior:** Fase 2 aprovada pelo usuario em 2026-12-05 22:36 -03,
com o banco ao vivo verificado (28 tabelas + 3 visoes, RLS aplicado, planos
4900/9900/19900 centavos). Os dois itens restantes da Fase 2 (suite de
isolamento ao vivo e teste de login Master/Manager em dev) foram diferidos
pela aprovacao e seguem pendentes — ver secao 3.

## 1. O que foi implementado

- **Auth do Master (Supabase Auth, e-mail/senha):** pagina `/master/login`
  (server component + server action `signIn`, Zod), sessao via
  `@supabase/ssr` (`createSessionClient` em `src/lib/supabase/server.ts`,
  cookies) com refresh no `middleware.ts` (so rotas `/master`, so quando
  as variaveis existem). **Portao `platform_admin`** em
  `src/lib/auth/master.ts`: `requirePlatformAdmin()` le
  `profiles.global_role` do banco a cada chamada e redireciona para
  `/master/login` quem nao tem sessao ou nao e admin. O layout
  `src/app/(master)/layout.tsx` aplica o portao a TODAS as paginas do
  Master (com `dynamic = "force-dynamic"`: nunca pre-renderizadas, nunca
  em cache estatico). Logout por server action.
- **Dashboard geral (`/master`):** total de tenants, tenants por status,
  assinaturas por status, **MRR contratado** (soma dos precos dos planos
  das assinaturas ATIVAS, calculado em codigo por
  `computeContractedMrr`) e os 10 `domain_events` mais recentes. Tudo vem
  do banco ao vivo; com 0 registros, mostra estado vazio. O MRR e
  rotulado na tela como receita contratada, **nao caixa recebido**.
- **CRM de leads (`/master/leads`):** lista (nome, contato, origem,
  estagio, proxima acao, data), formulario de criacao e formulario por
  linha para mudar estagio / proxima acao. Validacao Zod
  (`createLeadSchema`, `updateLeadSchema`, estagios
  new/contacted/qualified/proposal/won/lost). Escritas via service_role
  APOS revalidar `platform_admin` na server action; cada escrita grava
  `audit_logs` e a criacao grava tambem `domain_events` (tipo `novo_lead`).
- **Gestao de clientes (`/master/tenants`):** lista (nome, slug, status,
  plano), detalhe por tenant (dominios com status de verificacao, membros
  com cargo, assinaturas, template de identidade via `tenant_branding`),
  criacao (nome + slug) e mudanca de status (admin, com `audit_logs`).
  O status inicial e `'trial'` (default da coluna em 0002) — ver nota D3
  na secao 3.
- **Contratos e assinaturas (`/master/subscriptions`):** lista (tenant,
  plano, status, proximo vencimento, id externo Asaas) e detalhe com o
  historico de `billing_events` da assinatura. **Somente leitura**: nenhuma
  acao de pagamento, nenhuma cobranca, nenhum valor inventado. A tela
  avisa que pagamento so existe apos webhook Asaas validado (Fase 8).
- **Templates e dominios (`/master/templates`):** catalogo somente leitura
  dos 4 templates do banco e lista de todos os `tenant_domains` com status
  de verificacao (`verified_at` ou "nao verificado"). Nenhuma ativacao de
  dominio, nenhuma mudanca no Cloudflare.
- **Migration 0012** (`supabase/migrations/0012_leads_service_role.sql`):
  cria a politica `leads_service_role` (ver secao 9). **Criada no repo,
  NAO aplicada ao banco ao vivo** — precisa ser rodada no SQL Editor
  antes de o CRM de leads escrever (ver secao 8).
- **Sem Make nesta fase:** nenhum envio ao Make; apenas registros internos
  em `domain_events` (o envio comeca na Fase 10).
- **Componentes reutilizaveis:** `src/components/ui/select.tsx` (novo);
  `Card`, `Button`, `Input` reutilizados; formatacao em `src/lib/format.ts`
  (`formatBRL`, `formatDate`, `formatDateTime`).

## 2. O que funciona (verificado localmente)

- `npm run typecheck` — **passou** (`tsc --noEmit`, sem erros).
- `npm run build` — **passou** (Next.js 14.2.35, 15 rotas: `/master` e
  filhas como dinamicas `ƒ`, `/`, `/manager` e `/menu/[domain]` como
  antes; First Load JS 87.4 kB).
- `npm run test:isolation` — **27 testes passaram, 3 skipped** (ver secao 6).
- Smoke test do servidor de producao local (`next start`, porta 3101):
  `/` 200, `/manager` 200, `/master/login` 200 (mostra o formulario e o
  aviso "Supabase nao configurado"), `/master`, `/master/leads`,
  `/master/tenants/new`, `/master/subscriptions` **307 para
  `/master/login?error=config`** sem sessao, `POST /api/webhooks/asaas`
  **501** (como projetado). O portao funciona mesmo sem o Supabase
  configurado: sem sessao, ninguem entra no Master.
- Grep por segredos no repo: nenhum valor real, nenhuma chave; a
  `service_role` so aparece em `src/lib/supabase/server.ts` e
  `src/lib/master/audit.ts` (server-only) e no nome da variavel em
  `src/lib/env.ts`. Nao existe `.env` no repo.

## 3. O que NAO funciona ainda (honesto)

- **Login ao vivo nao testado:** nao ha chaves do Supabase neste ambiente,
  por isso o login com um `platform_admin` real, a leitura do dashboard
  com dados reais e as escritas (lead/tenant) **nao foram testadas contra
  o banco ao vivo**. O teste local prova o portao (redirecionamento) e o
  formulario, nao a sessao real. Passos pendentes do usuario: aplicar a
  0012 (secao 8), criar o primeiro `platform_admin` (secao 8) e testar o
  login em dev.
- **Migration 0012 nao aplicada ao banco ao vivo.** Ate ela ser rodada,
  criar lead e mudar estagio **falam com erro de RLS**; a tela mostra a
  mensagem pedindo para aplicar a 0012 (ver secao 9).
- **Status `'trial'` no cadastro de tenant (D3):** o default da coluna em
  0002 e `'trial'`, mas D3 diz que nao ha trial gratuito. Criar o tenant
  nao cria assinatura, nao cobra nada e nao libera acesso pago — mas o
  status inicial fica como `'trial'` ate a Fase 8 reconciliar o modelo
  (assinatura PENDING_PAYMENT + pagamento Asaas). Nao foi inventado fluxo
  de pagamento nesta fase.
- **Itens diferidos da Fase 2, ainda pendentes:** suite de isolamento ao
  vivo (`live.test.ts`, 3 skipped — precisa de `SUPABASE_URL`,
  `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`) e teste de login
  Master/Manager em dev.
- **Menu anonimo (Fase 5):** as visoes `public_menu_*` sao
  `security_invoker = true` e a 0008 nao cria policy de leitura anonima —
  um visitante sem login veria 0 linhas no Menu. Decisao pendente para a
  Fase 5 (policy anonima restrita ou visao `security_definer`).
- **Sem deploy, sem Asaas/Make.** Cloudflare Pages/Workers ainda nao foi
  testado com o adaptador `@cloudflare/next-on-pages` (D1).
- **Limites numericos dos planos sao proposta**, nao decisao de negocio.

## 4. Arquivos criados/alterados

89 ficheiros em `~/workspace/dayvi-food/` (excluindo `node_modules/` e
`.next/`). Criados nesta fase (21): `src/lib/auth/master.ts`,
`src/lib/format.ts`, `src/lib/master/audit.ts`,
`src/app/master/login/page.tsx`, `src/app/master/login/actions.ts`,
`src/app/(master)/layout.tsx`, `src/app/(master)/master/leads/page.tsx`,
`src/app/(master)/master/leads/actions.ts`,
`src/app/(master)/master/tenants/page.tsx`,
`src/app/(master)/master/tenants/new/page.tsx`,
`src/app/(master)/master/tenants/[id]/page.tsx`,
`src/app/(master)/master/tenants/actions.ts`,
`src/app/(master)/master/subscriptions/page.tsx`,
`src/app/(master)/master/subscriptions/[id]/page.tsx`,
`src/app/(master)/master/templates/page.tsx`,
`src/components/ui/select.tsx`,
`supabase/migrations/0012_leads_service_role.sql`,
`tests/isolation/master.test.ts`, `docs/fase-3-relatorio-abertura.md`.
Alterados: `src/lib/supabase/server.ts` (cliente de sessao),
`middleware.ts` (refresh de sessao em /master),
`src/modules/support/{schemas,types,service}.ts` (leads),
`src/modules/tenancy/{schemas,types,service}.ts` (status, detalhe),
`src/modules/billing/{types,service}.ts` (MRR, assinaturas, eventos),
`src/modules/branding/{types,service}.ts` (templates, dominios),
`src/modules/analytics/service.ts` (eventos recentes, countBy),
`src/app/(master)/master/page.tsx` (dashboard, antes placeholder),
`src/app/page.tsx` (texto Fase 3), `README.md`, `package.json` (0.3.0).
Nenhum ficheiro fora de `dayvi-food/` foi alterado.

## 5. Dependencias externas

- npm: mesmas da Fase 2 (`next@14.2.35`, `react@18`, `@supabase/ssr`,
  `@supabase/supabase-js`, `zod`, `tailwindcss@3`, `typescript@5`,
  `vitest@2`) — nenhuma dependencia nova. **Nenhuma conta/servico em
  nuvem foi criado, nenhuma chave foi usada.**

## 6. Testes executados (saida real)

```
npm run typecheck        -> tsc --noEmit, sem erros
npm run build            -> Compiled successfully; 15 rotas; First Load JS 87.4 kB
npm run test:isolation   -> Test Files 5 passed | 1 skipped (6)
                            Tests 27 passed | 3 skipped (30)
Smoke test (next start)  -> / 200, /manager 200, /master/login 200,
                            /master, /master/leads, /master/tenants/new,
                            /master/subscriptions 307 -> /master/login?error=config,
                            POST /api/webhooks/asaas 501
```

Os 3 skipped sao os testes ao vivo (`live.test.ts`), como na Fase 2.
Os 9 testes novos (`master.test.ts`) cobrem: schemas de lead/tenant
(validos e invalidos), `computeContractedMrr` (so assinaturas ATIVAS),
`countBy`, existencia e conteudo da 0012, existencia do portao
(`platform_admin` em `master.ts`, `requirePlatformAdmin` no layout) e
ausencia de `service_role` na pagina de login.

## 7. Erros encontrados (e corrigidos)

1. **Build falhava no prerender das paginas do Master** ("Supabase nao
   configurado" durante `Generating static pages`): o Next tentava
   pre-renderizar `/master/*` em build, mas as paginas dependem da sessao.
   Corrigido: `export const dynamic = "force-dynamic"` no layout do
   Master — as rotas passam a ser dinamicas (`ƒ`) e o portao roda por
   requisicao.
2. **Typecheck: tipos implicitos `any` nos callbacks de cookies** do
   `@supabase/ssr` (`setAll` em `server.ts` e `middleware.ts`) e
   `countBy` com constraint `Record<string, unknown>` rejeitando `Tenant[]`.
   Corrigido: tipos explicitos `{ name, value, options: CookieOptions }[]`
   e generico `countBy<T>(rows: T[], field: keyof T & string)`.
3. **`tenant_branding` nao tem `template_slug`**: a coluna real em 0004 e
   `template_id uuid references templates(id)`. O servico e a pagina de
   detalhe foram corrigidos para usar `template_id` (com o nome resolvido
   pelo mapa de templates).
4. **Smoke test inicial bateu num servidor velho:** a porta 3100 ainda
   tinha o `next-server` da Fase 2 rodando (PID 14583, desde 00:59), e o
   novo servidor falhou com `EADDRINUSE` — os 200/404 medidos eram do
   build antigo. Corrigido: processo antigo encerrado e smoke refeito na
   porta 3101, com os resultados da secao 2.
5. **RLS bloqueia escrita de leads (nao e erro de codigo):** ver secao 9
   — resolvido com a migration 0012 (a aplicar no banco ao vivo).

## 8. Proximas etapas (ordem)

1. **Aplicar a migration 0012 no projeto `katagrowth-food`** (navegador,
   SQL Editor, 1 query):
   `supabase/migrations/0012_leads_service_role.sql`
   (https://github.com/dayviceo/Katagrowth/blob/main/supabase/migrations/0012_leads_service_role.sql).
   Sem ela, criar lead / mudar estagio falha com erro de RLS.
2. **Criar o primeiro `platform_admin`** (acao manual do usuario, sem
   codigo): no painel do Supabase, em Authentication, criar o usuario
   (e-mail/senha do operador); depois, no SQL Editor, inserir a linha
   correspondente em `public.profiles`:
   ```sql
   insert into public.profiles (user_id, name, global_role)
   values ('<user_id do usuario criado>', 'Dayvidson', 'platform_admin');
   ```
   O `user_id` e o UUID do usuario em Authentication. Sem essa linha, o
   login nao entra no Master (o portao exige o perfil).
3. **Testar o login em dev** (com as variaveis do projeto no `.env`
   local): entrar em `/master/login`, conferir o dashboard, criar um lead
   de teste e um tenant de teste, mudar um estagio e um status, conferir
   `audit_logs` e `domain_events` no banco.
4. **Rodar a suite de isolamento ao vivo** (diferida da Fase 2):
   ```bash
   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run test:isolation
   ```
5. **Validar D1**: testar o adaptador Cloudflare
   (`@cloudflare/next-on-pages`) com este build; fallback Vercel Pro
   somente se houver limitacao real.
6. So entao, com o aceite desta Fase 3, comecar a **Fase 4 (FOOD MANAGER)**.

## 9. Migration 0012 — politica service_role para escrita de leads (2026-12-05)

**O que faltava:** a 0008 criou para `leads` apenas a politica de tenant
(`tenant_id IN (SELECT user_tenant_ids())`) e a leitura de admin
(`admin_read`, `for select`). Nenhuma politica permite INSERT, UPDATE ou
DELETE em `leads` — nem para o `service_role`, que com `FORCE RLS`
tambem precisa de politica explicita. Sem esta migration, as server
actions do CRM (criar lead, mudar estagio) falham no banco ao vivo com
erro de RLS, mesmo com o usuario sendo `platform_admin`.

**O que a 0012 faz:** `supabase/migrations/0012_leads_service_role.sql`
cria a politica `leads_service_role` (`for all using
(auth.role() = 'service_role') with check (auth.role() =
'service_role')`), no mesmo padrao das politicas de `audit_logs`,
`domain_events` e `billing_events` em 0008. **Nao altera nenhuma tabela
nem nenhuma politica existente** (usa `DROP POLICY IF EXISTS` + `CREATE
POLICY` so para a nova politica). Validacao estatica: 9/9 testes em
`tests/isolation/master.test.ts` (a 0012 existe, contem a politica e nao
tem DROP TABLE/DELETE). **Nao foi aplicada ao banco ao vivo** (sem acesso
ao navegador nesta etapa) — ver passo 1 da secao 8.

**Verificacao sistematica das outras escritas do Master:** criar tenant
e mudar status usam `tenants_service_role` (existe em 0008); `audit_logs`
e `domain_events` usam as politicas service_role de 0008. A 0012 era a
unica politica em falta para as escritas da Fase 3. As leituras do Master
usam o cliente de sessao do admin (`admin_read` em todas as tabelas
privadas; `plans`/`templates` legiveis por autenticados).
