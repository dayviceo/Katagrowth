# DAYVI FOOD — Fase 5: FOOD MENU (menu publico, sem login)
## Relatorio de abertura (formato da secao 16 do prompt mestre)

**Data:** 2026-12-05 | **Escopo:** FOOD MENU publico (sem login de
consumidor) + migration 0013 (acesso anonimo) | **Versao:** 0.5.0
**Decisoes aplicadas:** D1 (testar Cloudflare primeiro, fallback Vercel Pro),
D2 (Start R$49 / Grow R$99 / Pro R$199; limites numericos ainda propostos),
D3 (sem trial; 5 dias tolerancia + 10 dias grace), D4 (katagrowth.com.br).
D5 (Asaas) pendente, Fase 8.
**Aprovacao anterior:** Fase 4 aprovada pelo usuario em 2026-12-05 22:59 -03,
com o bucket `product-images` criado ao vivo e PUBLICO. Os itens pendentes
herdados (criar o primeiro `platform_admin`, criar o primeiro membro
`owner`, teste de login/CRUD em dev, suite de isolamento ao vivo, D1, D3)
seguem pendentes — ver secao 3.

## 1. O que foi implementado

- **Menu publico (`/menu/[domain]`, sem login):** substitui o placeholder
  da Fase 2. O restaurante e resolvido pelo slug do subdominio (header
  `x-tenant-slug` do middleware) ou pelo parametro da rota (slug ou
  dominio completo). Dominio/slug desconhecido ou restaurante nao
  publicado devolve a pagina **"Restaurante nao encontrado"** (200, nunca
  500); falha de leitura no banco devolve **"Cardapio indisponivel no
  momento"** (200, nunca 500). Sem Supabase configurado, a pagina tambem
  cai no estado "nao encontrado" — nenhum dado e inventado.
- **Leitura somente pelas visoes `public_menu_*` com anon key**
  (`src/modules/menu/service.ts`, `createMenuClient()` sem sessao e sem
  cookies): `public_menu_tenants` / `_categories` / `_products` (0007) e
  `public_menu_branding` / `_settings` / `_product_images` (0013, novas).
  Nunca a consulta do Manager, nunca as tabelas diretas, nunca
  `service_role` no Menu (verificado por teste estatico).
- **Bloqueador anonimo resolvido — opcao (a), migration 0013**
  (`supabase/migrations/0013_menu_anon_access.sql`, **NAO aplicada ao
  vivo**): 8 politicas `SELECT ... TO anon`, uma por tabela lida pelo
  Menu — `tenants` (so `status = 'active'`, nao removido),
  `tenant_domains`, `categories` (ativa, nao removida), `products` (nao
  removido, categoria ativa, tenant ativo — sem filtro por
  `is_available`, porque o indisponivel precisa aparecer esmaecido),
  `product_images` (so `approved = true`), `tenant_branding`,
  `tenant_settings` (so de tenant ativo) e `templates` (so ativos).
  Decisao documentada na propria migration: a opcao (b) (visoes
  `security_definer`) foi rejeitada porque contornaria o RLS e
  transferiria o isolamento para o codigo da visao; com
  `security_invoker` + politicas anonimas restritas, o isolamento
  continua sendo aplicado pelo Postgres em cada tabela. As politicas sao
  permissivas (OR) como as da 0008 e so permitem SELECT — nenhuma outra
  tabela ganha acesso anonimo (pedidos, assinaturas, membros, leads,
  auditoria continuam invisiveis ao anon). A migration e idempotente
  (`DROP POLICY IF EXISTS` + `CREATE POLICY`, `CREATE OR REPLACE VIEW`)
  e so referencia colunas que existem nas migrations do repo (nao usa
  as colunas legadas do banco ao vivo: `categories.position`,
  `products.image_path` / `products.is_active`).
- **Identidade e template:** logo e banner (URL publica do bucket
  `product-images`, resolvida no servidor), `primary_color` /
  `secondary_color` (so `#rrggbb` valido vira style), nome do template.
  As 4 variantes (`minimal`, `premium`, `fast_food`, `natural`)
  compartilham o MESMO layout e diferem em estilo (tipografia,
  espacamento, cantos, tamanho da foto) — nao sao 4 designs distintos;
  a personalizacao completa de template e a Fase 6. Limite honesto
  registrado aqui e em `docs/architecture/decisoes.md`.
- **Cardapio:** categorias e produtos com foto (primeira imagem aprovada
  por `sort_order`; sem foto, bloco neutro "Sem foto", nunca imagem
  falsa), descricao e preco formatado em R$ a partir de `price_cents`
  (`formatBRL`). Produto em destaque ganha o selo "Destaque";
  indisponivel (`is_available = false`) aparece esmaecido
  (`opacity-60`) com o selo "Indisponivel" e sem nenhuma acao.
  **Nao ha botao de pedido nem carrinho** — o pedido online chega na
  Fase 9 (o rodape informa isso como texto, nao como botao).
- **Busca em texto** (`MenuBrowser`, componente cliente): filtra o
  cardapio JA carregado por nome + descricao, sem acento e sem caixa
  alta, sem requisicao nova e sem resultado inventado. Sem busca, mostra
  tudo; sem resultado, "Nenhum item encontrado para ..."; sem nenhum
  item publicado, "Este restaurante ainda nao publicou itens no
  cardapio."
- **Contatos sempre visiveis no mobile:** barra fixa no rodape com os
  botoes que o restaurante realmente configurou — WhatsApp
  (`contacts.whatsapp` -> `wa.me`, DDD 55 assumido quando ausente),
  Instagram (`contacts.instagram` -> perfil) e Delivery
  (`external_links.delivery_url`, so `http(s)` valido). Sem link
  configurado, sem botao. Endereco (`contacts.address`) e horario de
  hoje (`opening_hours`, chaves `seg`..`dom` da Fase 4) aparecem no
  cabecalho quando configurados. Mesmas chaves que o Manager salva.
- **Cache:** `export const revalidate = 300` (5 minutos por tenant).
  Revalidacao sob demanda na mudanca de catalogo NAO existe ainda (fase
  posterior) — uma mudanca no Manager pode levar ate 5 minutos para
  aparecer no Menu.
- **Middleware movido para `src/middleware.ts` (correcao de bug
  pre-existente, ver secao 7):** o `middleware.ts` da raiz NUNCA foi
  registrado pelo Next neste projeto (manifesto vazio), entao o refresh
  de sessao e os headers de tenant do middleware nunca executaram desde
  a Fase 2. Com o arquivo em `src/`, o build registra o Middleware
  (88 kB) e o header `x-tenant-slug` chega de fato na pagina. O arquivo
  da raiz foi removido localmente (ver secao 4 sobre o push).

## 2. O que funciona (verificado localmente)

- `npm run typecheck` — **passou** (`tsc --noEmit`, sem erros).
- `npm run build` — **passou** (Next.js 14.2.35, 22 rotas + `ƒ Middleware`
  88 kB; `/menu/[domain]` dinamica `ƒ`, 2.75 kB, First Load JS 90 kB).
- `npm run test:isolation` — **63 testes passaram, 3 skipped** (ver secao 6).
- Smoke test do servidor de producao local (`next start`, porta 3103):
  `/` 200, `/menu/inexistente` **200 com "Restaurante nao encontrado"**,
  `/menu/qualquer` com `Host: cantina.katagrowth.com.br` **200 mostrando
  "cantina"** (slug do header vence o parametro) e com os headers de
  resposta `x-tenant-slug: cantina` e
  `x-tenant-domain: cantina.katagrowth.com.br` presentes,
  `/master` e `/manager` **307 para `/master/login?error=config`** e
  `/manager/login?error=config` sem sessao, `/master/login` e
  `/manager/login` 200.
- Grep por segredos no repo: nenhum valor real, nenhuma chave; a
  `service_role` nao aparece em nenhum ficheiro do Menu. Nao existe
  `.env` no repo.

## 3. O que NAO funciona ainda (honesto)

- **Menu ao vivo NAO testado:** nao ha chaves do Supabase neste
  ambiente e a migration 0013 NAO foi aplicada no banco ao vivo, por
  isso o cardapio com dados reais (tenant + dominio + produtos), as
  fotos e os botoes de contato **nao foram testados contra o banco ao
  vivo**. O teste local prova a resolucao por dominio/slug, a pagina de
  nao-encontrado, os filtros, os links e as regras de exibicao — nao a
  leitura real. Passos pendentes do usuario: aplicar a 0013 e criar o
  primeiro tenant/produtos (secao 8).
- **Sem revalidacao sob demanda:** mudanca no catalogo leva ate 5
  minutos para aparecer no Menu (`revalidate = 300`).
- **Templates parcialmente distintos:** as 4 variantes compartilham o
  layout; so estilo muda (ver secao 1). Personalizacao completa na
  Fase 6.
- **Itens herdados, ainda pendentes:** criar o primeiro `platform_admin`
  (Fase 3); criar o primeiro membro do restaurante (`tenant_members`
  `role='owner'`, Fase 4); teste de login Master/Manager e CRUD em dev
  (precisa das chaves do projeto no `.env` local); suite de isolamento
  ao vivo (`live.test.ts`, 3 skipped — precisa de `SUPABASE_URL`,
  `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`); D1 (Cloudflare
  Pages/Workers nao testado); D3 (status inicial `'trial'` continua
  sendo o default da 0002, a reconciliar na Fase 8).

## 4. Arquivos criados/alterados

Criados nesta fase (8): `supabase/migrations/0013_menu_anon_access.sql`,
`src/modules/menu/types.ts`, `src/modules/menu/helpers.ts`,
`src/modules/menu/service.ts`,
`src/modules/menu/components/MenuBrowser.tsx`,
`tests/isolation/menu.test.ts`, `docs/fase-5-relatorio-abertura.md`
(este relatorio), `src/middleware.ts` (movido da raiz; mesmo conteudo,
mais o fix de request headers da secao 7).
Alterados nesta fase (4): `src/app/menu/[domain]/page.tsx` (placeholder
da Fase 2 substituido pelo Menu real), `src/app/page.tsx` (texto "Fase 3
em andamento" atualizado para "Fase 5 concluida"), `package.json`
(versao 0.5.0), `docs/architecture/decisoes.md` (secao Fase 5).
Removido localmente (1): `middleware.ts` (raiz).
**Atencao no push:** o fluxo de snapshot do conector GitHub nao suporta
delecao de ficheiros — o `middleware.ts` da raiz permanece no GitHub
apos este push e precisa ser apagado por outro meio (interface web do
GitHub ou `git rm`). E inofensivo enquanto isso: com os dois ficheiros
presentes, o build registrou o `src/middleware` (verificado), e o da
raiz e ignorado pelo Next neste projeto.

## 5. Dependencias externas

- npm: mesmas da Fase 4 (`next@14.2.35`, `react@18`, `@supabase/ssr`,
  `@supabase/supabase-js`, `zod`, `tailwindcss@3`, `typescript@5`,
  `vitest@2`) — nenhuma dependencia nova. **Nenhuma conta/servico em
  nuvem foi criado, nenhuma chave foi usada, o banco ao vivo nao foi
  tocado.**

## 6. Testes executados (saida real)

```
npm run typecheck        -> tsc --noEmit, sem erros
npm run build            -> Compiled successfully; 22 rotas + Middleware 88 kB;
                            /menu/[domain] ƒ 2.75 kB / 90 kB First Load JS
npm run test:isolation   -> Test Files 7 passed | 1 skipped (8)
                            Tests 63 passed | 3 skipped (66)
Smoke test (next start)  -> / 200, /menu/inexistente 200 ("Restaurante nao
                            encontrado"), /menu/qualquer com Host
                            cantina.katagrowth.com.br 200 ("cantina",
                            headers x-tenant-slug/domain presentes),
                            /master e /manager 307 -> login?error=config,
                            /master/login e /manager/login 200
```

Os 3 skipped sao os testes ao vivo (`live.test.ts`), como nas Fases 2-4.
Os 21 testes novos (`menu.test.ts`) cobrem: `formatBRL` (centavos ->
R$), normalizacao de busca (acento/caixa), filtro por nome/descricao
(inclui categoria vazia some, sem busca devolve tudo),
`resolveTenantIdentifier` / `findTenantByIdentifier` (dominio, slug,
desconhecido -> null), pagina de nao-encontrado, links de WhatsApp /
Instagram / delivery (inclui rejeicao de `javascript:` e de texto sem
numero), horario de hoje (`seg`..`dom`, datas fixas 2026-12-05 sabado e
2026-12-07 segunda), primeira imagem por `sort_order`, cor hexadecimal
valida, variante de template (desconhecida -> minimal), componente sem
botao de pedido/carrinho e sem login, servico lendo SOMENTE visoes
`public_menu_*` sem `service_role`, `revalidate = 300`, e a 0013
(8 politicas anonimas SELECT restritas, 3 visoes novas com grant anon,
so colunas existentes no repo, sem `cost_price` / `position` /
`image_path` / `products.is_active`, politica de produtos sem filtro
por `is_available`).

## 7. Erros encontrados (e corrigidos)

1. **Middleware nao passava o slug para a pagina:** o middleware
   setava `x-tenant-slug` so nos headers da RESPOSTA, que nao chegam
   nas Server Components — o smoke test mostrou `/menu/qualquer` com
   Host de subdominio resolvendo "qualquer". Corrigido: o middleware
   agora seta os headers tambem nos REQUEST headers
   (`NextResponse.next({ request: { headers } })`).
2. **Middleware da raiz nunca era registrado:** mesmo apos o fix 1, o
   `middleware-manifest.json` do build continuava vazio
   (`"middleware": {}`) e nenhum header `x-tenant-*` aparecia — o
   `middleware.ts` da raiz e ignorado pelo Next neste projeto (com
   `src/app`, o arquivo so e reconhecido em `src/`). Corrigido: arquivo
   movido para `src/middleware.ts`; o build passou a registrar o
   Middleware e o smoke test confirmou o slug. **Isto e um bug latente
   desde a Fase 2:** o refresh de sessao do middleware e os headers de
   tenant nunca executaram de fato — os redirecionamentos 307 para
   login funcionavam pelos layouts, nao pelo middleware. Com o fix, o
   refresh passa a rodar de verdade nas rotas `/master` e `/manager`.
3. **Smoke test matou o proprio shell (de novo, como na Fase 4):**
   `pkill -f "next start -p 3103"` casou com o comando do teste. Daqui
   em diante: matar o servidor por PID (ficheiro `.pid` ou `ss -ltnp` /
   `fuser -k <porta>/tcp`), nunca por padrao de texto que aparece no
   proprio comando.
4. **3 testes falharam na primeira rodada (assertions, nao codigo):**
   as verificacoes estaticas de "sem carrinho / sem login / sem
   `position`" casavam com palavras nos COMENTARIOS do codigo e da
   migration. Corrigido: o teste remove comentarios antes de afirmar;
   e a assertion de `DROP POLICY IF EXISTS` estava em maiusculas
   enquanto a migration usa minusculas.
5. **Teste de horario usava dia da semana errado na primeira versao:**
   corrigido com datas verificadas (`date -d`: 2026-12-05 e sabado,
   2026-12-07 e segunda).

## 8. Proximas etapas (ordem)

1. **Aplicar a migration 0013 no banco ao vivo** (acao manual do
   usuario, sem codigo): no painel do Supabase, projeto
   `katagrowth-food`, SQL Editor, colar o conteudo de
   `supabase/migrations/0013_menu_anon_access.sql` e executar. Sem
   ela, o Menu anonimo continua vendo 0 linhas (o bloqueador original).
   Depois, conferir no SQL Editor que as politicas existem, por exemplo:
   ```sql
   select policyname from pg_policies
   where schemaname = 'public' and policyname like '%_menu_anon_read';
   -- esperado: 8 linhas (tenants, tenant_domains, categories, products,
   -- product_images, tenant_branding, tenant_settings, templates)
   select viewname from pg_views
   where schemaname = 'public' and viewname like 'public_menu_%';
   -- esperado: 6 visoes (3 da 0007 + 3 novas da 0013)
   ```
2. **Apagar o `middleware.ts` da raiz no GitHub** (o push desta fase
   nao apaga ficheiros — ver secao 4): na interface web, abrir o
   ficheiro e usar Delete, ou `git rm middleware.ts` num clone.
3. **Criar o primeiro tenant + dominio + produtos** (depois do
   `platform_admin` e do membro `owner`): no Master, criar o tenant;
   no Manager, criar categorias/produtos, subir e aprovar uma imagem,
   preencher WhatsApp/Instagram/endereco/horarios em Configuracoes.
   O tenant precisa estar com `status = 'active'` — o Menu so mostra
   tenant ativo (a 0013 nao muda o default `'trial'` da 0002; D3 segue
   para a Fase 8).
4. **Testar o Menu ao vivo em dev** (com as variaveis do projeto no
   `.env` local): abrir `/menu/<slug>` e o subdominio
   `<slug>.katagrowth.com.br/menu/<slug>` (ou a raiz do subdominio,
   quando o roteamento por subdominio chegar), conferir foto, preco,
   busca, produto indisponivel esmaecido e botoes de contato; conferir
   que um tenant suspenso/inativo nao aparece.
5. **Criar o primeiro `platform_admin`** (pendente desde a Fase 3) e o
   primeiro membro `owner` (Fase 4), se ainda nao criados.
6. **Testar login Master/Manager e CRUD em dev** e **rodar a suite de
   isolamento ao vivo** (diferida da Fase 2):
   ```bash
   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run test:isolation
   ```
7. **Validar D1**: testar o adaptador Cloudflare
   (`@cloudflare/next-on-pages`) com este build; fallback Vercel Pro
   somente se houver limitacao real.

## 9. Migration 0013 — o que aplicar ao vivo (2026-12-05)

A migration NAO foi aplicada aqui: nenhum acesso ao banco ao vivo foi
feito nesta fase, por regra. O ficheiro esta no repo em
`supabase/migrations/0013_menu_anon_access.sql` (idempotente — pode ser
rodado mais de uma vez sem efeito). Alem das 8 politicas anonimas, ela
cria as visoes `public_menu_branding`, `public_menu_settings` e
`public_menu_product_images` (todas `security_invoker=true`, SELECT
concedido a `anon` e `authenticated`). Risco se aplicada errado: nenhum
— as politicas so ADICIONAM leitura anonima restrita a dado publico de
tenant ativo; nenhuma politica existente e alterada ou removida (so
`DROP POLICY IF EXISTS` das proprias politicas `_menu_anon_read`, que
nao existem antes da primeira aplicacao). Se a aplicacao falhar por
coluna inexistente, o erro indicara a coluna — o teste estatico ja
garante que so colunas do repo sao referenciadas.
