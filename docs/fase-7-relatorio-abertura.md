# DAYVI FOOD — Fase 7: QR Codes e dominios
## Relatorio de abertura (formato da secao 16 do prompt mestre)

**Data:** 2026-12-15 | **Escopo:** QR Codes (menu + mesas) e
dominios no FOOD MANAGER, migration 0015 de grants, correcao do
card do Dashboard | **Versao:** 0.7.0
**Aprovacao anterior:** Fase 6 formalmente aprovada por Dayvidson
em 2026-12-15 04:52 -03 (template Premium aplicado e visto ao vivo
na Cantina Teste) e Fase 7 liberada. Producao segue no commit
81dae47c (Fase 6) em https://katagrowth.pages.dev — **nada desta
fase foi enviado ao GitHub, nenhum deploy foi iniciado, nenhuma
migration foi aplicada ao vivo nesta etapa.**

## 1. O que foi implementado

- **QR Codes no Manager (`/manager/qr`, nova rota,
  `runtime = "edge"`, item "QR Codes" no menu):**
  - **QR geral do cardapio** em qualquer plano, com registro
    opcional e idempotente em `qr_codes` (destination=menu, token
    unico gerado no backend).
  - **Mesas do salao:** CRUD completo (criar, editar numero/rotulo,
    excluir com exclusao logica do QR junto; numero excluido pode
    ser reativado). Cada mesa nasce com seu QR
    (destination=table, token unico). Validacao Zod no backend
    (numero 1–9999, rotulo ate 60 caracteres), tenant sempre da
    sessao, staff somente leitura, auditoria `table.create/update/
    delete` e `qr.register_menu`.
  - **Portao de plano** pelos limites PROPOSTOS ja existentes
    (D2): `max_tables` Start 0 / Grow 20 / Pro 100. Fora do plano,
    a tela explica e a action rejeita; nenhum preco novo inventado.
  - **QR real:** biblioteca `qrcode-generator` 1.4.4 (MIT, JS puro,
    sem dependencias, compativel com Edge Runtime). Desenho a
    partir da matriz de modulos, **baixar SVG** e **copiar link**
    funcionais, abrir o destino. Sem imagem falsa, sem botao morto.
  - **URL:** origem publica configuravel (`NEXT_PUBLIC_SITE_URL`;
    producao https://katagrowth.pages.dev) ou origem da
    requisicao — nunca o subdominio que ainda nao resolve.
    Formato documentado para a Fase 9: menu
    `{origem}/menu/{slug}`; mesa
    `{origem}/menu/{slug}?mesa={numero}&qr={token}`. O menu
    publico exibe "Mesa N" quando `mesa` vem valido (1–9999) e
    ignora o resto; nenhum pedido e criado nesta fase.
- **Dominios no Manager (`/manager/domains`, nova rota,
  `runtime = "edge"`, item "Dominios" no menu):**
  - Link que funciona hoje (origem publica + `/menu/<slug>`).
  - Subdominio registrado (`tenant_domains`, type=subdomain) com
    status honesto: **registrado, ainda nao ativo** — o
    `<slug>.katagrowth.com.br` ainda nao resolve; falta DNS da
    plataforma (decisao/passo futuro, D4). Nao promete que funciona.
  - **Dominio personalizado apenas preparado:** solicitar/cancelar
    (type=custom, verified_at nulo, validacao de hostname, recusa
    dominios da plataforma), portao `max_custom_domains` proposto
    (Start 0 / Grow 1 / Pro 3). Nada e ativado automaticamente;
    DNS e Cloudflare nao sao tocados.
  - Master (`/master/templates`): leitura de dominios mantida,
    texto atualizado para a realidade da Fase 7 (solicitacao no
    Manager, ativacao manual futura).
- **Migration `0015_authenticated_grants.sql` (idempotente, NAO
  aplicada ao vivo nesta etapa):** registra os GRANTs do papel
  `authenticated` aplicados manualmente via SQL Editor em
  2026-12-15 (tenant_members, tenants, profiles, tenant_branding,
  tenant_settings, categories, products, product_images,
  addon_groups, addon_options, tenant_domains, plans, templates,
  subscriptions, support_tickets) e adiciona `tables`, `qr_codes`
  e `audit_logs`, necessarios ao CRUD da Fase 7. Documenta a
  duplicidade dos dois arquivos 0014 (anon aplicado; auth amplo
  nunca aplicado inteiro) — nenhum arquivo apagado ou renomeado,
  pois o push snapshot nao deleta.
- **Card do Dashboard corrigido:** removidos os cards "Identidade
  visual — Fase 6, ainda nao disponivel" e "QR Codes e mesas —
  Fase 7, ainda nao disponivel"; o card de identidade linka para
  Identidade, QR Codes e Dominios. Restam como "em breve" apenas
  Pedidos (Fase 9) e Faturas/pagamentos (Fase 8).
- **Menu publico inalterado na leitura:** continua somente visoes
  `public_menu_*` com anon key; nenhum `service_role` no menu nem
  nas telas novas (escrita com cliente de sessao + RLS da 0008).

## 2. O que funciona (verificado localmente)

- `npm run typecheck` — **passou** (`tsc --noEmit`, sem erros).
- `npm run build` — **passou** (Next.js 14.2.35; rotas novas
  `/manager/qr` dinamica 8,66 kB / First Load 96 kB e
  `/manager/domains` dinamica; `/menu/[domain]` 3,58 kB).
- `npm run test:isolation` — **98 testes passaram, 3 skipped**
  (live, como antes). 11 testes novos em
  `tests/isolation/qr.test.ts` + 1 teste do Dashboard atualizado.
- Build do adaptador em copia do repo
  (`~/workspace/proactivity/scratch-fase7/`, `npm ci` +
  `npx @cloudflare/next-on-pages` com envs placeholder publicas,
  sem `.env.local`) — **exit 0**, "Build completed in 13.96s",
  `.vercel/output/static` gerado (copia apagada ao final).
- Smoke test (`next start` na copia, sem chaves reais, porta
  3117): `/` 200, `/manager/qr` 307 para
  `/manager/login?error=notenant`, `/manager/domains` 307 idem,
  `/auth/forgot-password` 200, `/menu/inexistente?mesa=7` devolve
  "Cardapio indisponivel" (esperado sem chaves reais — nao prova
  leitura ao vivo).

## 3. O que NAO funciona ainda (honesto)

- **Nada da Fase 7 esta ao vivo:** depende de aprovacao do
  Dayvidson para push + deploy e da aplicacao da migration 0015
  (secao 2: tables/qr_codes/audit_logs) no SQL Editor do Supabase.
  Sem a secao 2, o CRUD de mesas/QR pode falhar com permission
  denied ao vivo.
- **QR de mesa nao testado com celular real** escaneando o codigo
  impresso/tela; a matriz e o SVG sao gerados pela biblioteca e
  cobertos por teste, mas o scan fisico e o teste dele.
- **Subdominio e dominio personalizado nao abrem:** DNS da
  plataforma (katagrowth.com.br) e ativacao de dominio custom
  continuam futuros e manuais. Os QRs apontam para o link que
  funciona hoje (pages.dev).
- **Token do QR de mesa ainda nao e validado** pelo menu publico
  (so exibe a mesa); validacao e pedido sao da Fase 9.
- **Pendencias herdadas, ainda abertas:** upload de
  logo/banner/fotos depende de `SUPABASE_SERVICE_ROLE_KEY` nas env
  vars de Production do Cloudflare Pages; correcao de recuperacao
  de senha pronta localmente e nao publicada (secao 4) depende de
  Site URL no Supabase; suite de isolamento ao vivo (3 skipped);
  D3/trial a reconciliar na Fase 8; adaptador
  `@cloudflare/next-on-pages` arquivado (migracao futura).

## 4. Arquivos criados/alterados

Criados nesta fase (12):
`src/modules/qr/types.ts`,
`src/modules/qr/schemas.ts`,
`src/modules/qr/url.ts`,
`src/modules/qr/service.ts`,
`src/modules/qr/components/QrCard.tsx`,
`src/app/(manager)/manager/qr/page.tsx`,
`src/app/(manager)/manager/qr/actions.ts`,
`src/app/(manager)/manager/domains/page.tsx`,
`src/app/(manager)/manager/domains/actions.ts`,
`supabase/migrations/0015_authenticated_grants.sql`,
`tests/isolation/qr.test.ts`,
`docs/fase-7-relatorio-abertura.md` (este relatorio).
Alterados nesta fase (8):
`src/app/(manager)/layout.tsx` (nav QR Codes + Dominios),
`src/app/(manager)/manager/page.tsx` (cards do Dashboard),
`src/app/(master)/master/templates/page.tsx` (texto de dominios),
`src/app/menu/[domain]/page.tsx` (faixa "Mesa N"),
`tests/isolation/manager.test.ts` (1 teste atualizado),
`package.json` (0.7.0 + dependencia qrcode-generator),
`package-lock.json` (arvore congelada),
`docs/architecture/decisoes.md` (secao Fase 7).

**Pendentes de publicacao de etapa anterior (NAO alterados nesta
fase, listados para irem no mesmo pacote):**
`src/app/auth/forgot-password/page.tsx`,
`src/app/auth/reset-password/page.tsx`,
`src/lib/auth/password-reset.ts`,
`tests/isolation/password-reset.test.ts`,
links "Esqueci minha senha" em `src/app/manager/login/page.tsx` e
`src/app/master/login/page.tsx`, e `NEXT_PUBLIC_SITE_URL` em
`.env.example`. O fluxo so fecha ao vivo com a Site URL
configurada no Supabase (secao 8).

## 5. Dependencias externas

- Nova dependencia de runtime: `qrcode-generator@1.4.4` (MIT, JS
  puro, zero dependencias proprias) — escolhida por funcionar no
  Edge Runtime sem APIs Node, ao contrario de geradores que
  dependem de canvas/Buffer. Justificativa registrada em
  `decisoes.md`.
- Demais dependencias inalteradas. **Nenhuma conta/servico em
  nuvem foi criado, nenhuma chave foi usada, o banco ao vivo nao
  foi tocado, nenhum push/deploy foi feito.**

## 6. Testes executados (saida real)

```
npm run typecheck        -> tsc --noEmit, sem erros
npm run build            -> Compiled successfully; /manager/qr ƒ
                            8.66 kB / 96 kB; /manager/domains ƒ;
                            /menu/[domain] ƒ 3.58 kB / 91 kB
npm run test:isolation   -> Test Files  10 passed | 1 skipped (11)
                            Tests  98 passed | 3 skipped (101)
npx @cloudflare/next-on-pages (copia, envs placeholder)
                         -> exit 0; Build completed in 13.96s;
                            .vercel/output/static gerado
Smoke test (next start, copia sem chaves reais, porta 3117)
                         -> / 200, /manager/qr 307 -> login,
                            /manager/domains 307 -> login,
                            /auth/forgot-password 200,
                            /menu/inexistente?mesa=7 "indisponivel"
                            (esperado sem chaves reais)
```

Os 11 testes novos cobrem: resolucao de origem publica, formato
das URLs de menu/mesa, matriz e SVG reais do QR (URLs diferentes
geram QRs diferentes), validacao Zod de mesa e dominio (incl.
recusa de dominios da plataforma), portoes de plano propostos,
rotas com `runtime = "edge"`, actions com `requireCatalogWriter`
e sem `service_role`, menu publico sem `service_role` exibindo a
mesa, Dashboard sem os cards desatualizados, e a migration 0015
(grants + duplicidade do 0014 documentada, arquivos preservados).

## 7. Erros encontrados (e corrigidos)

1. **Teste antigo do Dashboard quebrou** (`manager.test.ts`
   afirmava que o Dashboard citava Fase 6/7 como futuras e nao
   linkava `/manager/qr`): afirmacao era da realidade pre-Fase 7.
   Corrigido o teste para a realidade nova (Fase 8/9 futuras;
   links reais para Identidade e QR).
2. **Copia para o build do adaptador falhou na primeira tentativa**
   (`tar: Cannot change ownership`): corrigido com
   `--no-same-owner` nos dois lados do pipe. Nenhum arquivo do
   repo foi afetado; `.env.local` confirmado fora da copia.
3. Nenhum erro de typecheck/build nesta fase.

## 8. Proximas etapas (ordem — o que precisa do Dayvidson)

1. **Aprovar este relatorio** e o pacote local (Fase 7 + correcao
   de recuperacao de senha da secao 4).
2. **Push ao GitHub + deploy Cloudflare Pages** (apos o sim dele;
   o push dispara o deploy automatico atual).
3. **Aplicar a migration 0015** no SQL Editor do Supabase
   (projeto katagrowth-food) — idempotente; a secao 2 e a que
   destrava mesas/QR ao vivo.
4. **Configurar a Site URL no Supabase** (Authentication → URL
   Configuration): Site URL `https://katagrowth.pages.dev` e
   Redirect URL `https://katagrowth.pages.dev/auth/reset-password`
   — fecha o fluxo de recuperacao de senha ao vivo.
5. **Adicionar `SUPABASE_SERVICE_ROLE_KEY`** nas env vars de
   Production do Cloudflare Pages + redeploy — destrava upload de
   logo/banner/fotos (pendencia conhecida, nao e da Fase 7).
6. **Trocar a senha do Manager** que apareceu em print em
   2026-12-15 (tratar como exposta) — pelo fluxo novo de
   recuperacao, apos os passos 2 e 4.
7. **Teste ao vivo dele:** cadastrar Mesa 1 na Cantina Teste,
   baixar/escanear o QR com o celular, conferir "Mesa 1" no menu;
   conferir a tela Dominios; testar o gate com tenant Start se
   houver um.
8. **Decisao futura de DNS** (fora desta fase): apontar
   katagrowth.com.br/subdominios no Cloudflare para o subdominio
   passar a resolver; so entao os QRs podem migrar de origem via
   `NEXT_PUBLIC_SITE_URL`.
9. Apos aprovacao da Fase 7: **Fase 8** (assinaturas/pagamentos
   Asaas — D5 sandbox pendente), na ordem do usuario.
