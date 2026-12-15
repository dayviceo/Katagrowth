# FOOD ORDER — Pedidos (delivery, retirada e mesa por QR)

Entrega local de 2026-12-15, por decisão do Dayvidson: pedidos puxados
para antes da Fase 8/Asaas. **Nada foi enviado ao GitHub, nenhum deploy
foi iniciado e a migration 0016 NÃO foi aplicada ao vivo.**

## Implementado

- **Carrinho nos 4 templates** (Minimal, Premium, Fast Food, Natural):
  botão "Pedir" em item disponível, modal com adicionais (grupos
  obrigatórios/opcionais, mínimo/máximo), quantidade e observação por
  item; carrinho persistente no aparelho (localStorage por
  restaurante), revisar/editar/remover; barra flutuante com contagem e
  subtotal de exibição. Item indisponível continua sem ação.
- **Checkout**: URL com `?mesa=N&qr=TOKEN` nasce em modo **MESA** (nome
  opcional, sem endereço); sem QR, **DELIVERY** (nome, telefone,
  endereço, referência) ou **RETIRADA**. Pagamento apenas registrado
  (Pix, dinheiro, cartão na entrega/mesa), com aviso explícito de que
  não há cobrança online. Taxa de entrega, pedido mínimo e tempo
  estimado exibidos antes de confirmar.
- **Backend** (`POST /api/orders`, Edge): Zod descarta qualquer preço
  enviado; servidor valida tenant ativo, produtos/adicionais do tenant
  e disponíveis, grupos do produto, token da mesa contra `qr_codes`
  (destination=table, tenant confere, não deletado, mesa ativa),
  limites de quantidade/itens/texto; **preços e total sempre do
  banco**; snapshot de nome/preço; idempotência por chave do cliente;
  inserção via service_role. Anon não acessa tabelas de pedidos.
- **Confirmação/acompanhamento** (`/pedido/[token]`): código curto
  (KG-XXXX), resumo, mesa ou endereço, status com polling de 8s, sem
  login do consumidor. Token público de 32 hex não adivinhável.
- **Manager — Pedidos** (`/manager/orders`, item no menu): lista com
  polling de 10s, destaque verde para pedido novo, som opcional com a
  tela aberta, filtro por status, detalhe completo (itens, adicionais,
  observações, **MESA em destaque** ou endereço/telefone, pagamento,
  total), avançar status e cancelar com confirmação. Status segue o
  enum real da 0001: `received → accepted → preparing → completed`
  (+ `cancelled`), com `order_status_history` e auditoria. Equipe
  (staff) opera pedidos; configuração é owner/manager.
- **Configuração de pedidos** em Configurações: aceitar pedidos,
  taxa de entrega, pedido mínimo, tempo estimado — gravada em
  `tenant_settings.menu_options.orders` (já exposta ao menu pela visão
  da 0013). Dashboard: card Pedidos real com contagem de novos.
- **Menu público** carrega adicionais pelas novas visões
  `public_menu_addon_*`; antes da 0016 ao vivo, tolera a ausência e
  segue como vitrine sem adicionais (não quebra).

## Funciona / não funciona (honesto)

- Funciona local: typecheck, build, 113 testes, build do adaptador,
  smoke de rotas. Regras de preço/isolamento/transição testadas.
- **Não testado ao vivo**: criar pedido real exige push/deploy +
  migration 0016 aplicada. Sem a 0016, o checkout falha com erro
  honesto e o menu segue vitrine.
- Não existe: cobrança online, push com tela fechada (som só com a
  tela de Pedidos aberta), impressão de comanda, cupom/desconto,
  agendamento, taxa por distância, limite de pedidos por plano.

## Migration a aplicar: 0016_food_order.sql

Colunas em `orders` (fulfillment, table_number, endereço, pagamento,
subtotal/taxa, public_token, short_code, idempotency_key), snapshot
de nomes, visões/políticas anônimas de adicionais, políticas
service_role que faltavam (FORCE RLS) e GRANTs authenticated de
pedidos. Idempotente onde possível. Aplicar inteira no SQL Editor do
Supabase (projeto katagrowth-food) antes do teste ao vivo.

## Arquivos

Criados (10): `supabase/migrations/0016_food_order.sql`,
`src/modules/orders/pricing.ts`,
`src/modules/orders/components/{OrderCart,OrderTracking,OrdersAutoRefresh}.tsx`,
`src/app/api/orders/route.ts`, `src/app/api/orders/[token]/route.ts`,
`src/app/pedido/[token]/page.tsx`,
`src/app/(manager)/manager/orders/{page,actions}.ts`,
`tests/isolation/orders.test.ts`, este relatório.

Alterados: `src/modules/orders/{types,schemas,service}.ts` (eram
stubs), `src/modules/menu/{types,service}.ts`,
`src/modules/menu/components/MenuBrowser.tsx`, templates
`{shared,minimal,premium,fastFood,natural}.tsx`,
`src/app/menu/[domain]/page.tsx`, `src/app/(manager)/layout.tsx`,
`src/app/(manager)/manager/page.tsx`,
`src/app/(manager)/manager/settings/{page,actions}.ts`,
`tests/isolation/{manager,templates}.test.ts` (expectativas antigas
de "sem pedidos" atualizadas), `docs/architecture/decisoes.md`,
`package.json` (0.8.0).

## Testes reais

- `npm run typecheck` — passou.
- `npm run build` — passou; `/manager/orders` ƒ 735 B,
  `/menu/[domain]` ƒ 7,58 kB, `/pedido/[token]` ƒ 1,87 kB.
- `npm run test:isolation` — **113 passaram, 3 skipped** (live);
  15 novos em `orders.test.ts` (total recalculado, preço adulterado
  descartado, outro tenant recusado, QR inválido recusado, grupo
  obrigatório/máximo, mínimo/pausado, transições, migration/isolamento
  estático).
- Adaptador em cópia `scratch-pedidos/` (envs placeholder, sem
  `.env.local`) — **exit 0**, build 11,72s, cópia apagada.
- Smoke local: `/` 200, `/manager/orders` 307 → login,
  `/menu/inexistente` 200 (não encontrado), `/pedido/<token>` 200,
  `POST /api/orders` inválido devolve erro JSON.

Erros encontrados e corrigidos: 2 testes antigos afirmavam "sem
pedidos" (atualizados para a nova realidade); tar da cópia precisou
ignorar ownership; `npm ci` na cópia retornou erro mas o adaptador
buildou com o cache — registrado como observação, não como prova.

## Roteiro de teste ao vivo para o Dayvidson

1. Aprovar o pacote → push/deploy.
2. Aplicar a **0016 inteira** no SQL Editor do Supabase.
3. Manager → Configurações: conferir aceitar pedidos, taxa e mínimo.
4. Escanear o QR da **Mesa 1**, pedir 1 item com adicional se houver,
   confirmar: abre a tela de acompanhamento com código e "Mesa 1".
5. Manager → **Pedidos**: o pedido aparece destacado como novo, com
   MESA 1 em evidência; avançar Aceitar → Preparando → Concluir e ver
   o status mudar na tela do cliente.
6. Pedir **delivery** pelo link do menu (nome, telefone, endereço) e
   conferir taxa/total e endereço no Manager.
7. Testar cancelar um pedido de teste com a confirmação marcada.

## Próximos passos

- Aprovação formal dos pedidos após o teste ao vivo.
- Depois: Fase 8 (Asaas) para assinatura; cobrança online do pedido
  do cliente é decisão separada, fora desta entrega.
