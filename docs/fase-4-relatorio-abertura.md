# DAYVI FOOD — Fase 4: FOOD MANAGER (painel do restaurante)
## Relatorio de abertura (formato da secao 16 do prompt mestre)

**Data:** 2026-12-05 | **Escopo:** FOOD MANAGER local (sem migration nova) | **Versao:** 0.4.0
**Decisoes aplicadas:** D1 (testar Cloudflare primeiro, fallback Vercel Pro),
D2 (Start R$49 / Grow R$99 / Pro R$199; limites numericos ainda propostos),
D3 (sem trial; 5 dias tolerancia + 10 dias grace), D4 (katagrowth.com.br).
D5 (Asaas) pendente, Fase 8.
**Aprovacao anterior:** Fase 3 aprovada pelo usuario em 2026-12-05 22:47 -03,
com o banco ao vivo verificado (28 tabelas + 3 visoes, RLS aplicado, planos
4900/9900/19900 centavos, migration 0012 aplicada). Os itens pendentes
herdados (criar o primeiro `platform_admin`, teste de login em dev, suite
de isolamento ao vivo, D1, D3, Menu anonimo da Fase 5) seguem pendentes —
ver secao 3.

## 1. O que foi implementado

- **Auth do Manager (Supabase Auth, e-mail/senha):** pagina `/manager/login`
  (server component + server action `signInManager`, Zod), sessao via
  `@supabase/ssr` com refresh no `middleware.ts` (agora tambem nas rotas
  `/manager`, so quando as variaveis existem). **Portao de membro** em
  `src/lib/auth/manager.ts`: `requireManager()` resolve o tenant pela linha
  em `tenant_members` (a mais antiga, se houver mais de uma) — o tenant_id
  nunca vem de dado enviado pelo cliente. Sem vinculo, o login devolve para
  `/manager/login?error=notenant` com a explicacao. O operador da plataforma
  sem vinculo de membro nao entra no Manager (o ambiente dele e o Master).
  O layout `src/app/(manager)/layout.tsx` aplica o portao a TODAS as paginas
  do Manager (com `dynamic = "force-dynamic"`). Logout por server action.
  **Cargos:** `staff` e somente leitura no catalogo e nas configuracoes
  (botoes escondidos + bloqueio na server action com `?error=role`);
  `manager` e `owner` escrevem; so `owner` gerenciaria membros (fluxo de
  convite chega com o onboarding, nao ha auto-cadastro aqui).
- **Dashboard (`/manager`):** nome/slug/status do tenant, contagens reais
  (categorias, produtos, imagens, grupos de adicionais) com o limite do plano
  ao lado, assinatura atual (plano, status, proximo vencimento), template de
  identidade (somente leitura) e a secao "Em breve" com os modulos fora de
  escopo — Pedidos (Fase 9), QR Codes e mesas (Fase 7), Identidade visual
  (Fase 6), Faturas e pagamentos (Fase 8) — como cartoes informativos, nunca
  como botoes (nao ha rota quebrada por tras deles).
- **Cardapio (`/manager/catalog`):** CRUD completo de categorias (criar,
  editar nome/ordem/ativa, remover por soft-delete com `deleted_at`,
  restaurar removidas) e produtos (criar, remover por soft-delete; edicao
  completa na pagina de detalhe). Preco digitado em reais ("12,50") e
  convertido para centavos no backend (`parsePriceBRL`); o banco so guarda
  integer de centavos. Remover categoria com produtos falha com mensagem
  clara (FK restrict). Zod em todas as escritas; cada criacao grava
  `audit_logs` (via cliente de sessao, policy `audit_logs_tenant_access`).
- **Limites de plano aplicados na criacao** (`src/lib/manager/limits.ts`):
  `max_products`, `max_categories`, `max_images`, `max_addon_groups` lidos
  de `plans.limits` pelo `current_plan_id` do tenant. Quando o limite e
  atingido, a escrita e bloqueada com mensagem e caminho de upgrade (falar
  com o operador). **Tenant sem plano:** usa os limites PROPOSTOS do Food
  Start e mostra o aviso amarelo no dashboard — nunca inventa que o tenant
  tem um plano que nao tem.
- **Detalhe do produto (`/manager/catalog/products/[id]`):** edicao completa,
  **imagens** (upload para o Supabase Storage, bucket `product-images`,
  caminho `{tenant_id}/{product_id}/...`; imagens entram como nao aprovadas
  e so aparecem no Menu apos aprovacao no FOOD STUDIO) e **vinculo de grupos
  de adicionais** ao produto. Upload com limite de 5 MB e validacao de tipo.
- **Adicionais (`/manager/addons`):** CRUD de grupos (nome, obrigatorio,
  min/max de escolhas, com `max_choices >= min_choices` validado) e opcoes
  com preco extra em reais; vinculo com produtos na pagina de detalhe.
- **Configuracoes (`/manager/settings`):** horarios de funcionamento (7 dias,
  HH:MM, dia fechado = campos vazios), contatos (WhatsApp, Instagram,
  endereco) e link de delivery — colunas reais de `tenant_settings` (0004):
  `opening_hours`, `external_links`, `contacts` (jsonb). `menu_options` nao
  e editado aqui e e preservado no upsert (coluna unique por tenant).
- **Assinatura (`/manager/subscription`, somente leitura):** plano atual,
  status, proximo vencimento, historico de `billing_events` e lista de planos
  com o atual marcado. Nenhuma acao de pagamento; a tela avisa que pagamento
  so existe apos webhook Asaas validado (Fase 8).
- **Suporte (`/manager/support`):** abrir chamado (assunto + mensagem) e
  listar os chamados do restaurante com status. A resposta do operador chega
  pelo Master; nao ha chat em tempo real nesta fase.
- **Estatisticas (`/manager/stats`):** somente contagens de dados existentes
  (categorias, produtos por categoria, disponiveis/em destaque, imagens,
  grupos, eventos internos por tipo). Nenhum numero de trafego, visita ou
  venda inventado — essas metricas chegam com o Menu (Fase 5) e os Pedidos
  (Fase 9).
- **Escritas com cliente de sessao (RLS), nao service_role:** todas as
  escritas do Manager usam `createSessionClient()` — as policies
  `*_tenant_access` (0008) fazem o isolamento no banco. A unica excecao e o
  upload de imagem (`src/lib/manager/storage.ts`, server-only), que usa o
  service_role porque nao existem policies de Storage — ver secao 9.
- **Nenhuma migration nova nesta fase:** todas as tabelas do Manager ja
  existem desde 0004/0005. Nenhuma alteracao no banco ao vivo.

## 2. O que funciona (verificado localmente)

- `npm run typecheck` — **passou** (`tsc --noEmit`, sem erros).
- `npm run build` — **passou** (Next.js 14.2.35, 22 rotas: `/manager` e
  filhas como dinamicas `ƒ`; First Load JS 87.4 kB).
- `npm run test:isolation` — **42 testes passaram, 3 skipped** (ver secao 6).
- Smoke test do servidor de producao local (`next start`, porta 3102):
  `/` 200, `/manager/login` 200, `/master/login` 200, `/manager`,
  `/manager/catalog`, `/manager/addons`, `/manager/settings`,
  `/manager/subscription`, `/manager/support`, `/manager/stats`,
  `/manager/catalog/products/00000000-0000-0000-0000-000000000000`
  **307 para `/manager/login?error=config`** sem sessao,
  `POST /api/webhooks/asaas` **501** (como projetado). O portao funciona
  mesmo sem o Supabase configurado: sem sessao, ninguem entra no Manager.
- Grep por segredos no repo: nenhum valor real, nenhuma chave; a
  `service_role` so aparece em `src/lib/supabase/server.ts`,
  `src/lib/master/audit.ts` e `src/lib/manager/storage.ts` (server-only).
  Nao existe `.env` no repo.

## 3. O que NAO funciona ainda (honesto)

- **Login e CRUD ao vivo nao testados:** nao ha chaves do Supabase neste
  ambiente, por isso o login com um membro real, as leituras com dados reais
  e as escritas (categoria/produto/imagem) **nao foram testadas contra o
  banco ao vivo**. O teste local prova o portao (redirecionamento), os
  formularios e a validacao, nao a sessao real. Passos pendentes do usuario:
  criar o primeiro membro (secao 8) e testar em dev.
- **Upload de imagem depende do bucket `product-images`:** o bucket ainda
  nao existe no projeto (nao foi criado nesta fase — ver secao 9). Sem ele,
  o upload falha e a tela mostra a mensagem pedindo a criacao. O codigo do
  upload, o vinculo em `product_images` e a URL publica ja estao prontos.
- **Tenant sem plano usa limites propostos do Food Start** (ver secao 1):
  e um fallback honesto, nao um plano confirmado. O Master ainda nao tem
  tela para associar plano ao tenant (chega com a gestao de assinaturas).
- **Itens herdados, ainda pendentes:** criar o primeiro `platform_admin`
  (Fase 3); teste de login Master/Manager em dev; suite de isolamento ao
  vivo (`live.test.ts`, 3 skipped — precisa de `SUPABASE_URL`,
  `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`); D1 (Cloudflare
  Pages/Workers nao testado); D3 (status inicial `'trial'` continua sendo
  o default da 0002, a reconciliar na Fase 8); Menu anonimo (Fase 5).
- **Sem deploy, sem Asaas/Make.** Limites numericos dos planos sao proposta,
  nao decisao de negocio.

## 4. Arquivos criados/alterados

121 ficheiros em `~/workspace/dayvi-food/` (excluindo `node_modules/` e
`.next/`). Criados nesta fase (22): `src/lib/auth/manager.ts`,
`src/lib/manager/limits.ts`, `src/lib/manager/audit.ts`,
`src/lib/manager/forms.ts`, `src/lib/manager/storage.ts`,
`src/app/manager/login/page.tsx`, `src/app/manager/login/actions.ts`,
`src/app/(manager)/layout.tsx`, `src/app/(manager)/manager/page.tsx`,
`src/app/(manager)/manager/catalog/page.tsx`,
`src/app/(manager)/manager/catalog/actions.ts`,
`src/app/(manager)/manager/catalog/products/[id]/page.tsx`,
`src/app/(manager)/manager/catalog/products/[id]/actions.ts`,
`src/app/(manager)/manager/addons/page.tsx`,
`src/app/(manager)/manager/addons/actions.ts`,
`src/app/(manager)/manager/settings/page.tsx`,
`src/app/(manager)/manager/settings/actions.ts`,
`src/app/(manager)/manager/subscription/page.tsx`,
`src/app/(manager)/manager/support/page.tsx`,
`src/app/(manager)/manager/support/actions.ts`,
`src/app/(manager)/manager/stats/page.tsx`,
`tests/isolation/manager.test.ts`.
Alterados nesta fase (9): `src/modules/catalog/schemas.ts`,
`src/modules/catalog/service.ts`, `src/modules/catalog/types.ts`,
`src/modules/branding/schemas.ts`, `src/modules/branding/service.ts`,
`src/modules/branding/types.ts`, `src/modules/support/schemas.ts`,
`src/modules/support/service.ts`, `src/modules/support/types.ts`,
`middleware.ts` (refresh de sessao tambem em `/manager`),
`package.json` (versao 0.4.0). `docs/fase-4-relatorio-abertura.md` (este
relatorio).

## 5. Dependencias externas

- npm: mesmas da Fase 3 (`next@14.2.35`, `react@18`, `@supabase/ssr`,
  `@supabase/supabase-js`, `zod`, `tailwindcss@3`, `typescript@5`,
  `vitest@2`) — nenhuma dependencia nova. **Nenhuma conta/servico em
  nuvem foi criado, nenhuma chave foi usada.**

## 6. Testes executados (saida real)

```
npm run typecheck        -> tsc --noEmit, sem erros
npm run build            -> Compiled successfully; 22 rotas; First Load JS 87.4 kB
npm run test:isolation   -> Test Files 6 passed | 1 skipped (7)
                            Tests 42 passed | 3 skipped (45)
Smoke test (next start)  -> / 200, /manager/login 200, /master/login 200,
                            /manager, /manager/catalog, /manager/addons,
                            /manager/settings, /manager/subscription,
                            /manager/support, /manager/stats,
                            /manager/catalog/products/<uuid>
                            307 -> /manager/login?error=config,
                            POST /api/webhooks/asaas 501
```

Os 3 skipped sao os testes ao vivo (`live.test.ts`), como nas Fases 2 e 3.
Os 15 testes novos (`manager.test.ts`) cobrem: schemas de categoria/produto/
adicionais (validos e invalidos), `parsePriceBRL` (virgula/ponto, rejeicao
de texto e negativos), bloqueio de limite (`current >= max`), cargos
(staff somente leitura, manager/owner escrevem), horarios HH:MM, settings
com as colunas reais de `tenant_settings`, chamado de suporte, existencia
do portao (`tenant_members` em `manager.ts`, `requireManager` no layout),
existencia das 8 rotas do Manager, ausencia de migration nova (catalogo
desde 0005), escritas com cliente de sessao (sem `createServiceRoleClient`
nas actions) e modulos fora de escopo como informacao (sem rota quebrada).

## 7. Erros encontrados (e corrigidos)

1. **Teste falhou na primeira rodada:** `manager.test.ts` afirmava que
   `catalog/actions.ts` continha `createSessionClient`, mas as actions
   recebem o cliente via `getManagerContext()` (`forms.ts`). A afirmacao
   estava errada, nao o codigo. Corrigido: o teste agora verifica
   `requireCatalogWriter` nas actions e `createSessionClient` em
   `forms.ts`.
2. **Typecheck: `parsed.seg` possivelmente undefined** no teste de horarios
   (record com chaves opcionais). Corrigido com acesso opcional
   (`parsedHours.seg?.open`).
3. **Smoke test matou o proprio shell:** o `pkill -f "next start"` casou
   com o comando do teste e encerrou o processo antes do fim. Os resultados
   das rotas ja tinham sido impressos; os processos restantes foram
   encerrados por PID depois. Nenhum servidor ficou rodando.
4. **Comentario em `manager.ts` continha `platform_admin`:** o teste
   estatico que garante que o portao do Manager nao menciona o perfil de
   admin falharia pelo comentario. Corrigido: comentario reescrito como
   "operador da plataforma".

## 8. Proximas etapas (ordem)

1. **Criar o bucket `product-images`** no projeto `katagrowth-food`
   (navegador, painel do Supabase, Storage > New bucket, nome
   `product-images`, **Public**). Sem ele, o upload de imagem falha com a
   mensagem da secao 9. Opcional, para leitura publica via URL: nenhuma
   policy extra e necessaria quando o bucket e publico; o upload continua
   sendo feito pelo backend (service_role), nunca pelo navegador.
2. **Criar o primeiro membro do restaurante** (acao manual do usuario, sem
   codigo): no painel do Supabase, em Authentication, criar o usuario
   (e-mail/senha do dono/gerente); depois, no SQL Editor, vincular o usuario
   ao tenant em `tenant_members`:
   ```sql
   insert into public.tenant_members (tenant_id, user_id, role)
   values ('<id do tenant>', '<user_id do usuario criado>', 'owner');
   ```
   O `tenant_id` e o UUID do tenant em `public.tenants`; o `user_id` e o UUID
   do usuario em Authentication. Sem essa linha, o login nao entra no
   Manager (o portao exige o vinculo). O primeiro tenant pode ser criado no
   Master (`/master/tenants/new`) depois de criar o `platform_admin`.
3. **Criar o primeiro `platform_admin`** (pendente desde a Fase 3): criar o
   usuario em Authentication e inserir em `public.profiles` a linha com o
   `user_id` dele e `global_role = 'platform_admin'`.
4. **Testar em dev** (com as variaveis do projeto no `.env` local): entrar
   em `/manager/login` com o membro criado, criar categoria e produto de
   teste, subir uma imagem, criar um grupo de adicionais e vincula-lo,
   salvar horarios, abrir um chamado e conferir `audit_logs` no banco.
5. **Rodar a suite de isolamento ao vivo** (diferida da Fase 2):
   ```bash
   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run test:isolation
   ```
6. **Validar D1**: testar o adaptador Cloudflare
   (`@cloudflare/next-on-pages`) com este build; fallback Vercel Pro
   somente se houver limitacao real.

## 9. Bucket `product-images` — passo pendente no Supabase (2026-12-05)

O upload de imagens foi implementado com o caminho
`{tenant_id}/{product_id}/{uuid}-{arquivo}` no bucket `product-images`
(Fase 1: "buckets por tenant" — implementado como UM bucket com pastas por
tenant, porque buckets sao criados no painel/API, nao por migration). O
upload usa o service_role no backend (server-only) apos a server action
revalidar o manager e a posse do produto; a leitura publica usa
`getPublicUrl`. **O bucket nao existe ainda no projeto**: a criacao e um
passo manual no painel (secao 8, item 1). Ate ele existir, o upload falha
e a tela mostra a mensagem pedindo a criacao — nenhum arquivo e perdido
silenciosamente e nenhuma imagem falsa e exibida. Se o operador preferir
criar por SQL, o equivalente e:
```sql
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true);
```
Nenhuma migration foi criada para isso nesta fase, seguindo a regra de nao
tocar o banco ao vivo sem necessidade: a criacao do bucket e um passo
operacional do painel, nao uma mudanca de schema.
