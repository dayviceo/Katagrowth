# Correcoes do video + Financeiro — relatorio (2026-12-15)

Origem: video do Dayvidson as 20:54 -03, apos o primeiro pedido real
(KG-KEV8, Mesa 1). Nada pushado, nenhum deploy, migration nao aplicada
ao vivo nesta entrega. Versao 0.9.0.

## Causa de cada erro do video

1. **Som desligava ao recarregar** — a preferencia vivia so na memoria
   do componente (`useState(false)`). Qualquer reload/queda resetava.
2. **Editar produto quebrava (Application error)** — a pagina consulta
   `product_addon_groups` com o cliente de sessao, mas a tabela nunca
   recebeu GRANT para `authenticated` ao vivo (existia so no
   `0014_menu_auth_grants.sql`, nunca aplicado inteiro — ver 0015).
   Permission denied -> excecao nao tratada -> tela de erro.
3. **Grupo "Combos" nao salvava** — minimo 2 e maximo 1: a validacao
   estava certa, a mensagem ("Confira os campos") e que nao explicava.
   E combo nao e grupo de adicionais (ver abaixo).
4. **Estatisticas quebrava** — mesmo motivo do item 2, com
   `domain_events` sem grant.

**Auditoria completa de grants** (todas as tabelas que Manager/Master
consultam com sessao x migrations aplicadas 0015+0016+0017): tambem
faltavam `billing_events` (Master > Assinatura > eventos), `leads`
(Master > Leads) e `studio_assets`. `templates` ja tinha grant na
0015. No `service_role` faltavam grants em `leads`, `domain_events`,
`audit_logs` e insert/update em `tenants` (Master cria/edita
restaurante). Tudo na migration 0018.

## O que foi corrigido/construido

- **Migration 0018** (`supabase/migrations/0018_grants_financeiro.sql`,
  idempotente): grants acima + tabelas `finance_entries` e
  `finance_settings` com `tenant_id`, RLS forcado, policies de tenant
  e admin_read, grants authenticated. A meta mensal NAO fica em
  `tenant_settings.menu_options` porque menu_options e exposto ao Menu
  publico (visao da 0013) e meta e dado interno.
- **Som persistente** por restaurante no localStorage do aparelho
  (`katagrowth:orders-sound:<tenant>`): recarregar nao desliga; bip
  duplo em pedido novo. Honesto na tela: apos reload, o navegador
  exige um clique/toque para liberar o audio (politica de autoplay) —
  a tela mostra "Som ligado — toque ou clique uma vez na tela..." ate
  liberar, depois "Som ligado e liberado neste aparelho". Aba fechada
  nao toca (sem push nesta entrega).
- **Editar produto e Estatisticas defensivos**: cada consulta isolada
  (`Promise.allSettled`); falha vira aviso ambar e o resto da pagina
  continua utilizavel. Nunca mais Application error por uma consulta.
- **Adicionais compreensivel**: mensagem especifica ("O minimo de
  escolhas nao pode ser maior que o maximo. Ex.: minimo 0 e maximo 3,
  ou minimo 1 e maximo 1..."), validacao imediata no cliente antes de
  enviar, cartao de ajuda com exemplo (Bacon +R$ 5, Ovo +R$ 3) e a
  explicacao: **combo e produto/categoria de preco fechado** (categoria
  Combos + "Combo X-Burger + refrigerante"), nao grupo de adicionais.
- **Financeiro** (`/manager/finance`, item no menu apos Pedidos):
  periodos hoje/7 dias/30 dias/mes atual (fuso America/Sao_Paulo);
  receita so de pedidos **concluidos**, ticket medio, pedidos por
  status, receita por mesa/delivery/retirada, produtos mais vendidos
  (quantidade e receita, com adicionais), grafico de barras por dia em
  CSS, lancamentos manuais de despesas (insumos, aluguel, equipe,
  taxas, marketing, outros) e outras receitas com criar/editar/excluir
  com confirmacao (staff leitura, owner/manager escreve, auditoria),
  despesas por categoria, resultado = receita de pedidos + outras
  receitas − despesas, margem %, meta mensal com barra de progresso.
  Aviso explicito na tela: estimativa operacional, nao contabilidade.
  Estatisticas linka para o Financeiro sem duplicar numeros.

## Testes reais

- `npm run typecheck` — passou.
- `npm run build` — passou (`/manager/finance` dinamica, 96,3 kB).
- `npm run test:isolation` — **124 passaram, 3 skipped** (live).
  11 novos em `tests/isolation/finance.test.ts`: receita so de
  concluidos, ticket medio, resultado/margem, categorias, mais
  vendidos com adicionais, periodos/fuso, meta, categoria x tipo,
  minimo>maximo com mensagem, grants da 0018, som persistente.
- Adaptador `@cloudflare/next-on-pages` em copia
  `scratch-financeiro/` — **exit 0** (12,22s), copia apagada.
- Smoke local: `/` 200, `/manager/finance` 307 -> login (sem sessao),
  `/manager/stats` 307.

## Como testar ao vivo (apos aprovacao, push e deploy)

1. Aplicar a **migration 0018 inteira** no SQL Editor do Supabase
   (projeto katagrowth-food) — colar o arquivo e Run. Esperado:
   Success. Rodar de novo nao quebra (idempotente).
2. Cardapio > X-Burger Teste > editar preco/descricao e salvar;
   vincular um grupo de adicionais. Sem tela de erro.
3. Estatisticas abre com as contagens.
4. Pedidos: ligar o som, recarregar a pagina — continua ligado
   (clique uma vez na tela se o navegador pedir). Fazer um pedido de
   teste e ouvir o bip.
5. Adicionais: criar "Adicionais do lanche" minimo 0 maximo 3, opcoes
   Bacon 5,00 e Ovo 3,00; vincular ao X-Burger. Tentar minimo 2
   maximo 1 e ver a mensagem explicando. Combo: categoria Combos +
   produto de preco fechado.
6. Financeiro: conferir a receita do pedido KG-KEV8 concluido
   (R$ 25,90 no mes), lancar uma despesa de teste (ex.: insumos
   R$ 10,00 hoje) e ver resultado/margem mudarem; definir uma meta
   mensal e ver a barra; editar e excluir o lancamento de teste.

## Limites honestos

- Financeiro cobre os ultimos ~40 dias de pedidos/lancamentos por
  consulta (periodos oferecidos sao hoje/7/30/mes) e ate 2.000 pedidos
  na janela — suficiente para a demonstracao e operacao inicial;
  relatorio anual/exportacao ficam para depois.
- Resultado depende de lancamento manual das despesas: despesa nao
  lancada nao aparece. Nao e contabilidade nem apura imposto/taxa de
  cartao automaticamente.
- Som so com a tela de Pedidos aberta; sem notificacao push.
- Nada disto esta ao vivo ainda: falta aprovacao, push/deploy e a
  aplicacao da 0018 pelo Dayvidson no SQL Editor.
