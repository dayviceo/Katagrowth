# DAYVI FOOD — Fase 6: Templates e personalizacao
## Relatorio de abertura (formato da secao 16 do prompt mestre)

**Data:** 2026-12-07 | **Escopo:** 4 templates distintos no menu
publico + editor de identidade no FOOD MANAGER | **Versao:** 0.6.0
**Decisoes aplicadas:** D1 (Cloudflare Pages primeiro — deploy atual
em producao, commit 339bf414), D2 (Start R$49 / Grow R$99 / Pro
R$199; limites numericos ainda propostos, inclusive
`features.all_templates`), D3 (sem trial; 5 dias tolerancia + 10 dias
grace), D4 (katagrowth.com.br). D5 (Asaas) pendente, Fase 8.
**Aprovacao anterior:** Fase 5 aprovada pelo usuario em 2026-12-07
10:04 -03, apos teste ao vivo do menu em
https://katagrowth.pages.dev/menu/cantina-teste. O deploy em producao
esta no commit 339bf414 (Cloudflare Pages, adaptador
@cloudflare/next-on-pages 1.13.16, todas as 22 rotas dinamicas com
`runtime = 'edge'`). Os itens pendentes herdados seguem pendentes —
ver secao 3.

## 1. O que foi implementado

- **4 templates REALMENTE distintos no menu publico**
  (`/menu/[domain]`, sem login): o limite honesto da Fase 5 (mesmo
  layout, so estilo) esta resolvido. Cada template tem layout,
  hierarquia, grade de produtos e tratamento de foto proprios, todos
  mobile-first, sem duplicar codigo:
  - **Minimal** (`minimal.tsx`): lista de uma coluna; cabecalho
    compacto com logo a esquerda; foto pequena quadrada (h-20 w-20)
    a esquerda do produto; preco abaixo da descricao.
  - **Premium** (`premium.tsx`): editorial; banner em destaque
    (h-64) com o nome sobre a foto, logo centralizada sobrepondo o
    banner, titulos de categoria centralizados com divisores, foto
    grande no topo do cartao (h-44), produto em destaque com contorno
    na cor da marca.
  - **Fast Food** (`fastFood.tsx`): cabecalho na cor da marca com o
    nome em caixa alta; grade de 2 colunas; foto quadrada
    (aspect-square) no topo do cartao; preco como selo na cor da
    marca; bordas grossas.
  - **Natural** (`natural.tsx`): fundo claro (stone-50); banner em
    cartao arredondado; logo centralizada com contorno; cartoes bem
    arredondados (rounded-3xl) com sombra suave e foto grande
    arredondada (h-36 rounded-2xl).
  - Pecas comuns em `templates/shared.tsx` (busca, barra de contatos,
    rodape, foto ou "Sem foto", selos): o que e regra de negocio e
    igual nos 4; o que e design difere. O `MenuBrowser` ficou fino:
    escolhe o componente pela variante, aplica as variaveis de cor e
    tipografia e delega.
- **Busca, indisponivel, destaque e contatos valem em todos os
  templates:** busca filtra o cardapio carregado (mesmo comportamento
  da Fase 5); produto indisponivel aparece esmaecido (`opacity-60`)
  com o selo "Indisponivel" e sem nenhuma acao; destaque ganha o selo
  "Destaque"; botoes de contato so aparecem quando configurados
  (WhatsApp, Instagram, delivery); sem foto aprovada, bloco neutro
  "Sem foto" — nunca imagem gerada ou falsa. **Nao ha botao de pedido
  nem carrinho** — o pedido online chega na Fase 9 (o rodape informa
  isso como texto, nao como botao).
- **Tipografia escolhida pelo restaurante:** `tenant_branding.
  typography` passa a ser usada de verdade (a Fase 5 ignorava a
  coluna). Valores fechados — `system` (padrao), `serif` (elegante),
  `rounded` (amigavel) — validados no backend (Zod) e convertidos em
  pilha de fontes no Menu (`typographyFontStack`); qualquer outro valor
  cai na pilha do sistema e nunca vira CSS arbitrario. A tipografia e
  a fonte BASE do menu; o template controla tamanho, peso, espacamento
  e composicao — nenhum template forca fonte propria.
- **Identidade no FOOD MANAGER (`/manager/identity`, nova rota,
  `runtime = 'edge'`):** o restaurante (owner/manager; staff e
  somente leitura) escolhe o template, define cores primaria e
  secundaria, tipografia, logo e banner. Entrada no menu de navegacao
  do Manager ("Identidade"). A pagina mostra o plano atual e o link
  real do menu publico (`/menu/<slug>`).
  - **Template:** cartoes de radio com nome e descricao (de
    `templates.base_config`). O template base (Minimal) vale em
    qualquer plano; Premium, Fast Food e Natural exigem
    `features.all_templates` (Grow/Pro, D2). Template fora do plano
    aparece desabilitado COM a explicacao ("Disponivel nos planos Grow
    e Pro"), nunca como botao morto — e a server action rejeita a
    escolha mesmo assim (`?error=template`).
  - **Cores:** texto em `#rrggbb` com amostra da cor salva; validacao
    no backend (Zod). Sem cor valida, o menu usa o padrao neutro.
  - **Logo e banner:** upload para o bucket `product-images`
    (publico, ja existente), pasta `{tenant_id}/branding/` (funcao
    nova `uploadBrandingImageFile`, service_role server-only apos
    revalidar o manager; JPG/PNG/WebP ate 5 MB, mesmo padrao do
    upload de foto de produto). Remocao por checkbox no formulario
    principal. Logo e banner sao 2 arquivos fixos por tenant e NAO
    contam no limite `max_images` do plano (que conta linhas de
    `product_images`) — decisao registrada em
    `docs/architecture/decisoes.md`.
  - **Backend:** `tenantBrandingSchema` (Zod: template uuid existente
    e ativo, cores `#rrggbb`, tipografia fechada),
    `upsertTenantBranding` (cliente de sessao do manager — a policy
    `tenant_branding_tenant_access` da 0008 ja permite a escrita),
    auditoria `branding.update` / `branding.upload_logo` /
    `branding.upload_banner`, `revalidatePath` da pagina e do menu
    publico (`/menu/<slug>`).
- **Menu continua lendo SOMENTE as visoes `public_menu_*` com anon
  key:** nenhuma consulta nova, nenhuma tabela direta, nenhum
  `service_role` no Menu. A identidade (template, cores, tipografia,
  logo, banner) ja vinha pela visao `public_menu_branding` (0013) —
  nada mudou na leitura.
- **Nenhuma migration nova:** as colunas de `tenant_branding` (0004),
  a policy de escrita do membro (0008), os grants de `authenticated`
  (0014) e a visao `public_menu_branding` (0013) ja existiam. Nao ha
  arquivo `0015_*` nesta fase — e um teste estatico garante isso.

## 2. O que funciona (verificado localmente)

- `npm run typecheck` — **passou** (`tsc --noEmit`, sem erros).
- `npm run build` — **passou** (Next.js 14.2.35; rota nova
  `/manager/identity` dinamica `ƒ`, 175 B; `/menu/[domain]` `ƒ`
  3.58 kB, First Load JS 90.9 kB; Middleware 88.2 kB).
- `npm run test:isolation` — **81 testes passaram, 3 skipped** (ver
  secao 6).
- Build do adaptador em copia do repo
  (`~/workspace/proactivity/scratch-fase6/`, `npm ci` +
  `npx @cloudflare/next-on-pages` com as envs publicas) — **exit 0**,
  `.vercel/output/static` gerado com as Functions de todas as rotas
  (copia apagada ao final).
- Smoke test do servidor de producao local (`next start`, copia sem
  chaves do Supabase, portas 3107-3110, morto por `fuser -k
  <porta>/tcp`, nunca por padrao de texto): `/` 200,
  `/menu/inexistente` **200 com "Restaurante nao encontrado"**,
  `/manager/identity` **307 para
  `/manager/login?error=config`** sem Supabase configurado (e
  `?error=notenant` com as chaves, sem sessao) — o mesmo comportamento
  das outras paginas do Manager.
- Grep por segredos no repo: nenhum valor real, nenhuma chave; a
  `service_role` nao aparece em nenhum ficheiro do Menu nem da
  identidade (o upload usa `createServiceRoleClient` server-only, como
  o upload de foto de produto da Fase 4). Nao existe `.env` novo no
  repo (o `.env.local` local ja existia e nao entra no push).

## 3. O que NAO funciona ainda (honesto)

- **Menu com a identidade nova NAO testado ao vivo:** o teste local
  prova os 4 layouts, a validacao, o portao de plano e o build do
  adaptador — nao a leitura real da identidade de um tenant nem o
  upload de logo/banner no bucket ao vivo. O teste ao vivo depende do
  push desta fase + deploy + um tenant com identidade configurada
  (passos na secao 8). O menu em producao hoje (commit 339bf414)
  continua com o layout unico da Fase 5 ate o deploy da Fase 6.
- **Sem previa do template no Manager:** a pagina de Identidade
  mostra nome e descricao de cada template, mas nao uma miniatura do
  layout. O restaurante confere o resultado no link do menu publico.
  Previa visual fica para fase posterior.
- **Sem revalidacao sob demanda no catalogo:** continua o
  `revalidate = 300` da Fase 5 — mas a acao de identidade ja chama
  `revalidatePath` do menu do proprio tenant, entao mudanca de
  identidade reflete na hora; mudanca de catalogo ainda leva ate 5
  minutos.
- **Itens herdados, ainda pendentes:** criar o primeiro
  `platform_admin` (Fase 3); teste de login Master/Manager e CRUD em
  dev; suite de isolamento ao vivo (`live.test.ts`, 3 skipped —
  precisa de `SUPABASE_URL`, `SUPABASE_ANON_KEY` e
  `SUPABASE_SERVICE_ROLE_KEY`); D3 (status inicial `'trial'` continua
  sendo o default da 0002, a reconciliar na Fase 8).

## 4. Arquivos criados/alterados

Criados nesta fase (9):
`src/modules/menu/components/templates/shared.tsx`,
`src/modules/menu/components/templates/minimal.tsx`,
`src/modules/menu/components/templates/premium.tsx`,
`src/modules/menu/components/templates/fastFood.tsx`,
`src/modules/menu/components/templates/natural.tsx`,
`src/app/(manager)/manager/identity/page.tsx`,
`src/app/(manager)/manager/identity/actions.ts`,
`tests/isolation/templates.test.ts`,
`docs/fase-6-relatorio-abertura.md` (este relatorio).
Alterados nesta fase (10):
`src/modules/menu/components/MenuBrowser.tsx` (reescrito como
delegador fino para os templates),
`src/modules/menu/helpers.ts` (`typographyFontStack`),
`src/lib/plans/limits.ts` (`templateAllowedByPlan`),
`src/modules/branding/schemas.ts` (tipografia + `tenantBrandingSchema`),
`src/modules/branding/service.ts` (`upsertTenantBranding`),
`src/lib/manager/storage.ts` (`uploadBrandingImageFile`),
`src/app/(manager)/layout.tsx` (item "Identidade" no menu),
`tests/isolation/menu.test.ts` (1 teste atualizado: indisponivel
agora e verificado nos 4 templates + pecas comuns),
`package.json` (versao 0.6.0),
`docs/architecture/decisoes.md` (secao Fase 6).
**Nao alterados:** `package-lock.json`, `.npmrc`, configuracoes de
build do Cloudflare, nenhuma migration, `src/app/menu/[domain]/page.tsx`,
`src/modules/menu/service.ts` (leitura do Menu intacta).

## 5. Dependencias externas

- npm: mesmas da Fase 5 (`next@14.2.35`, `react@18`,
  `@supabase/ssr`, `@supabase/supabase-js`, `zod`, `tailwindcss@3`,
  `typescript@5`, `vitest@2`) — nenhuma dependencia nova. O adaptador
  `@cloudflare/next-on-pages@1.13.16` continua como devDependency
  (arquivado pela Cloudflare; ver relatorio da Fase 5/estado do
  deploy). **Nenhuma conta/servico em nuvem foi criado, nenhuma chave
  foi usada, o banco ao vivo nao foi tocado, nenhum push foi feito.**

## 6. Testes executados (saida real)

```
npm run typecheck        -> tsc --noEmit, sem erros
npm run build            -> Compiled successfully; /manager/identity ƒ
                            175 B; /menu/[domain] ƒ 3.58 kB / 90.9 kB
npm run test:isolation   -> Test Files  8 passed | 1 skipped (9)
                            Tests  81 passed | 3 skipped (84)
npx @cloudflare/next-on-pages (copia, com envs publicas)
                         -> exit 0; Build completed in 12.84s;
                            .vercel/output/static gerado
Smoke test (next start, copia sem chaves)
                         -> / 200, /menu/inexistente 200
                            ("Restaurante nao encontrado"),
                            /manager/identity 307 ->
                            /manager/login?error=config
```

Os 3 skipped sao os testes ao vivo (`live.test.ts`), como nas Fases
2-5. Os 14 testes novos (`templates.test.ts`) cobrem: portao de
template por plano (Start so Minimal; Grow/Pro todos),
`tenantBrandingSchema` (cores validas/invalidas, tipografia fechada,
uuid), `typographyFontStack` (3 pilhas + fallback),
`templateVariant` (desconhecido -> minimal), existencia e exportacao
dos 4 componentes, indisponivel esmaecido + pecas comuns em cada
template, marcadores de layout proprios por template (e a ausencia da
grade do outro), delegacao do MenuBrowser (4 componentes, variaveis
de cor/tipografia, sem `service_role`), pagina de Identidade (Edge,
campos, upload, radio desabilitado fora do plano, link do menu),
actions (portao, Zod, upsert, auditoria, revalidacao, sem
`service_role` direto), `upsertTenantBranding` (upsert por tenant,
cliente de sessao), `uploadBrandingImageFile` (pasta `branding/`) e a
ausencia de migration nova (colunas ja existem na 0004). O teste do
menu atualizado (`menu.test.ts`, 21 testes) verifica o indisponivel
nos 4 templates e nas pecas comuns, em vez do `MenuBrowser` antigo.

## 7. Erros encontrados (e corrigidos)

1. **Typecheck falhou 1 vez (tipo, nao logica):** no `minimal.tsx`
   o endereco (`contacts.address`, `unknown`) era renderizado
   direto. Corrigido: usar `getContactAddress`, como os outros 3
   templates.
2. **Smoke test atingiu um servidor velho na porta 3106:** havia um
   `next-server` de sessao anterior escutando na 3106, e o meu
   servidor falhou com EADDRINUSE — os curls bateram no servidor
   velho (`/manager/identity` 404, `/menu/inexistente` 500). O
   servidor velho NAO foi morto (nao e desta fase). Corrigido:
   smoke refeito em portas livres (3107-3110), morto por
   `fuser -k <porta>/tcp`.
3. **Smoke test com as chaves embutidas no build:** a copia do teste
   do adaptador foi construida COM as envs publicas, e o Next embute
   `NEXT_PUBLIC_*` no bundle — o servidor "configurado" tentou ler o
   Supabase (que trava nesta VM) e o menu devolveu "Cardapio
   indisponivel" em vez de "Restaurante nao encontrado". Nao e bug da
   Fase 6 (a pagina e o servico nao mudaram): e artefato do build com
   chaves. Corrigido: rebuild da copia SEM as envs — ai o menu
   devolveu "Restaurante nao encontrado", igual a Fase 5.
4. **Radio desabilitado nao e enviado pelo navegador:** um template
   atual fora do plano (ex.: plano rebaixado) apareceria marcado e
   desabilitado, e o formulario o enviaria como vazio — o que
   zeraria o template ao salvar. Corrigido: sem valor no formulario,
   a acao mantem o `template_id` atual.
5. **Afirmacao errada no rascunho do teste de plano:** o teste
   afirmava comportamento para slug desconhecido que contradizia o
   comentario. Corrigido: removidas as afirmacoes (o portao so e
   chamado com slugs reais do banco).

## 8. Proximas etapas (ordem)

1. **Revisar este relatorio e o diff local** (nada foi enviado ao
   GitHub nesta fase, por instrucao): arquivos da secao 4.
2. **Enviar ao GitHub (parent)** pelo fluxo de snapshot do conector
   (os 9 arquivos novos + os 10 alterados; atencao: o fluxo nao
   apaga ficheiros — aqui nenhuma delecao e necessaria).
3. **Deploy no Cloudflare Pages** (parent): o push dispara o deploy
   automatico com as configuracoes atuais (build
   `npx @cloudflare/next-on-pages`, saida `.vercel/output/static`).
   O build do adaptador ja foi provado nesta fase com exit 0.
4. **Testar ao vivo no celular (usuario):** abrir
   https://katagrowth.pages.dev/menu/cantina-teste com o template
   Minimal (atual da Cantina Teste); no Manager, em Identidade,
   trocar para Premium, salvar e conferir o menu novo; trocar as
   cores e a tipografia e conferir; enviar logo e banner e conferir.
   Testar tambem o portao: um tenant no plano Start (ou sem plano)
   ve Premium/Fast Food/Natural desabilitados com a explicacao.
5. **Depois do teste ao vivo e da aprovacao da Fase 6:** Fase 7 (QR
   Codes e dominios), na ordem do usuario.
6. **Pendencias herdadas (secao 3):** `platform_admin`, teste de
   login/CRUD em dev, suite de isolamento ao vivo, D3 (Fase 8).

## 9. Sem migration nesta fase

Nenhum arquivo `.sql` novo foi criado e nada precisa ser aplicado no
banco ao vivo: `tenant_branding` ja tem `template_id`, `logo_path`,
`banner_path`, `primary_color`, `secondary_color` e `typography`
(0004); a policy `tenant_branding_tenant_access` (0008) ja permite
escrita do membro; os grants de `authenticated` ja existem (0014); a
visao `public_menu_branding` (0013) ja expoe tudo o que o Menu
precisa. O teste estatico em `templates.test.ts` trava essa
afirmacao: se um dia faltar uma coluna, o teste quebra antes do
deploy.
