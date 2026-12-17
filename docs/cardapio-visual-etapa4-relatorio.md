# KataGrowth — Referências Visuais, Etapa 4: Garçom e Conferência Visual (v0.31.0)

Data: 2026-12-17 · Estado: **construído localmente, sem push, sem deploy e
sem migration nova** (usa a 0022 já aplicada). Aguardando aprovação do
Dayvidson. Nada aqui está aprovado até ele testar no aparelho.

Decisão dele (2026-12-17 09:18 -03): foto da mesa/área **direto no card**
do garçom, toque amplia.

## 1. Implementado localmente

### Base compartilhada

- `src/modules/orders/order-visual.ts` (puro): foto do produto (aprovada
  primeiro, depois ordem cadastrada, só a primeira), foto do local
  (foto da mesa, senão foto da área), área e rótulo da mesa; resolução
  por `table_id` com reserva pelo número. Sem foto = `null` honesto,
  nunca foto falsa nem `<img src="">`.
- `src/modules/orders/visual-service.ts`: leitura tolerante a falha —
  mesas, áreas e fotos em paralelo, cada uma com reserva vazia. Foto é
  apoio: se a leitura falhar, a operação segue igual, só sem miniatura.
- `src/modules/orders/components/OrderVisuals.tsx`: `PlacePhoto`
  (miniatura leve 80×64 direto no card, toque amplia na casca única de
  diálogo com foco no Fechar; sem foto, placeholder "Sem foto do
  local"), `ItemCheckList` (miniatura 48/56px, quantidade + nome,
  adicionais em selos de destaque "+ Bacon", observação destacada) e
  `ItemThumbStrip` (faixa compacta com selo de quantidade).

### Garçom

- Cada card (fila das mesas, minhas entregas, aguardando garçom) mostra
  a **foto da mesa/área direto no card**, logo abaixo de "MESA N", com
  a área em destaque ("Área · Mesa N"). Toque amplia pra conferir o
  local antes de sair com a bandeja.
- Itens com **miniaturas de conferência** e adicionais em destaque na
  fila e nas minhas entregas; aguardando ganha faixa compacta.
- Disponibilidade, aceitar, chamar atenção, indo levar, entregue,
  segundo simultâneo e permissões intactos.

### Alerta de atribuição

- O alerta anti-distração do garçom mostra a **foto da mesa/área** com
  legenda e os **itens resumidos com miniaturas**; o do entregador
  mostra os itens. Som, vibração, contagem regressiva, aceitar/recusar,
  foco preso e wake lock sem alteração.

### Entregador e retirada

- Entregador: itens com miniaturas pra conferência no balcão antes de
  sair; endereço continua o destaque, sem foto de local inventada.
- Retirada pronta em Pedidos: faixa compacta de miniaturas junto ao
  aviso de balcão, pra conferência rápida de quem entrega.

### Pedidos (dono/atendente)

- Sem poluir a lista: dentro de "Detalhes do pedido", seção
  **"Conferência visual"** com miniaturas dos itens e, em pedido de
  mesa, foto da mesa/área com toque pra ampliar. Telefone continua só
  no detalhe. Abas, filtros, busca, polling, alerta global, pagamento,
  cupom, cancelar, reatribuir e relato de problema intactos.

### Tema e responsivo

- Tokens `--kg-*` nos dois temas, texto mínimo 12px, `min-w-0`/
  `break-words` sem rolagem horizontal, alvos ≥44px, miniaturas
  `loading="lazy"`.

## 2. Limites honestos

- Foto do local e dos itens são as **atuais** cadastradas, não retrato
  da época do pedido.
- Mesa sem foto própria e sem área com foto mostra placeholder — a
  referência só existe se o dono cadastrar na Etapa 2.
- Julgamento visual no celular (garçom com bandeja, alerta apitando,
  dois temas) é do Dayvidson; nada declarado aprovado antes disso.

## 3. Testes

- `npm run typecheck` limpo.
- `npm run test:isolation`: **584 passaram, 3 pulados** (13 novos em
  `cardapio-visual-etapa4.test.ts`: prioridade da foto aprovada, mesa >
  área, sem foto honesto, resolução id > número, itens de conferência,
  diálogo/lazy/placeholder/tokens). Expectativa de versão antiga
  atualizada para 0.31.0.
- `npm run build` limpo.
- Adaptador Cloudflare em cópia `scratch-visual4`: **exit 0**
  (build 41,41s), cópia apagada depois.
- Smoke local: `/`, `/manager/login`, `/menu/cantina-teste` 200;
  `/manager/waiter` e `/manager/orders` sem sessão 307.

## 4. Arquivos

Novos: `src/modules/orders/order-visual.ts`,
`src/modules/orders/visual-service.ts`,
`src/modules/orders/components/OrderVisuals.tsx`,
`tests/isolation/cardapio-visual-etapa4.test.ts`, este relatório.
Alterados: `src/modules/team/components/DeliveryScreen.tsx`,
`src/modules/team/components/AssignmentAlert.tsx`,
`src/app/(manager)/manager/orders/page.tsx`,
`tests/isolation/cardapio-visual-etapa2.test.ts` (versão),
`docs/architecture/decisoes.md`, `package.json` (0.31.0).
