# Prioridade global e operação por função — relatório de abertura

Origem: relato do Dayvidson em 2026-12-16 04:36 -03, com screenshot:
pedido Mesa 1 (KG-XZWP, "Recebido") apareceu só na tela Pedidos do
garçom, sem ação possível para ele. Exigência: pedido é prioridade
independente da aba aberta, também para o dono, e faltam funções de
operação do garçom e provavelmente dos outros cargos.

Diagnóstico confirmado no código: `canAdvanceKitchen` excluía
garçom/entregador (via o pedido, não operava), a atribuição só
acontecia no "pronto" e o alerta em tela cheia só existia na tela da
função.

**Estado: construído local, versão 0.13.0. Sem push, sem deploy, sem
migration nova. Aguardando aprovação do Dayvidson.**

## O que entrou

### 1. Alerta global de pedido (qualquer aba, dono incluído)

- Camada global no layout do Manager (`GlobalOrderAlert`) com
  polling leve a cada 8s em `GET /api/manager/order-alerts` (Edge,
  sessão obrigatória; tenant e função vêm do vínculo do membro,
  nunca de parâmetro).
- Pedido relevante para a função abre alerta prioritário por cima de
  qualquer tela, com som repetido (respeita a preferência de som
  existente por restaurante; botão "Ativar som" no próprio alerta),
  vibração, destino/código/total, próximo passo e **ações reais**
  (aceitar, pegar e levar, aceitar/recusar atribuição) sem sair da
  aba atual.
- Badge com a contagem de pendências no link **Pedidos** do topo e
  no título da aba, enquanto houver pendente.
- **Dispensar não apaga:** "Agora não" esconde o alerta, o badge
  continua e o alerta **volta em 60 segundos** se o pedido continuar
  sem aceite.
- Relevância por função: dono/gerente/atendente = todo pedido novo +
  pronto sem responsável; cozinha = novo para aceitar + aceito
  aguardando preparo; garçom = mesa nova + pronta dele aguardando
  aceite + pronta sem dono; entregador = idem para delivery.
- Sem duplicar: nas telas **Pedidos** e **Cozinha** o overlay não
  abre (a própria tela já é a prioridade, com som/flash/botões
  locais); na tela Garçom/Entregas, a atribuição aguardando aceite
  continua com o alerta em tela cheia próprio. O badge vale sempre.
- Atribuições vencidas são expiradas/reatribuídas também no polling
  do alerta, para não ficar preso em quem não aceitou.

### 2. Operação do garçom completa

Na tela Garçom, **fila completa das mesas** além das entregas:

- **Novos:** aceitar pedido da mesa (confirma o pedido; a cozinha
  ainda começa o preparo e é alertada).
- **Aceitos/preparando:** acompanhar com próximo passo claro e
  **chamar atenção da cozinha** (aviso interno no sino para
  cozinha/atendente/dono/gerente, com dedupe de 5 minutos e
  auditoria).
- **Prontos:** aceitar/recusar atribuição (alerta tela cheia já
  existia), pegar pronto sem dono, indo levar, entregue.
- Garçom **não** cancela, não opera delivery/retirada e não mexe em
  financeiro/configuração — barrado no servidor, não só no menu.

### 3. Operação dos outros cargos

- **Entregador:** fila completa do delivery com endereço/telefone —
  aceitar delivery novo, chamar atenção, aceitar/recusar atribuição,
  pegar pronto sem dono, retirar no balcão/saiu para entrega
  ("indo entregar"), entregue. Não opera mesa, não cancela.
- **Cozinha:** aceita, começa preparo, marca pronto e entrega
  retirada no balcão; fila completa com status e próximo passo.
  Não cancela nem conclui mesa/delivery (quem leva conclui).
- **Atendente/gerente/dono:** tudo, incluindo cancelar com modal e
  reatribuir responsável.
- Toda ação passa por `allowedOrderActions()` **no servidor**
  (função × tipo × status × atribuição), com histórico e auditoria.
  A trava de tipo também entrou no serviço de entrega: garçom só
  leva mesa, entregador só leva delivery, mesmo com reatribuição
  manual antiga cruzada.

### 4. Pedidos coerentes com a função

- Botões de cada card vêm da mesma matriz: nada de pedido visível
  sem ação possível para quem deveria operar, e nada de botão que o
  servidor recusaria.
- Texto do **próximo passo** em Pedidos, Cozinha e filas
  ("Aguardando aceite — cozinha, atendente ou garçom da mesa",
  "Aguardando Ana aceitar e levar", etc.).

### 5. Sem migration nova

Justificativa: status, atribuição, `notifications` (sino) e
`audit_logs` existentes cobrem alerta, chamar atenção e auditoria.
Nenhuma coluna/tabela nova foi necessária — nada para aplicar no SQL
Editor nesta entrega.

## Matriz de permissões por função

| Ação | Dono | Gerente | Atendente | Cozinha | Garçom | Entregador |
|---|---|---|---|---|---|---|
| Aceitar pedido novo | todos | todos | todos | todos | só mesa | só delivery |
| Começar preparo | sim | sim | sim | sim | não | não |
| Marcar pronto | sim | sim | sim | sim | não | não |
| Chamar atenção da cozinha | — | — | — | — | mesa aceita/preparando | delivery aceito/preparando |
| Aceitar/recusar atribuição | — | — | — | — | mesa dele | delivery dele |
| Pegar pronto sem dono | — | — | — | — | mesa | delivery |
| Indo levar / saiu p/ entrega | — | — | — | — | mesa dele | delivery dele |
| Entregue (concluir) | todos | todos | todos | só retirada | mesa dele | delivery dele |
| Cancelar (modal) | sim | sim | sim | não | não | não |
| Reatribuir responsável | sim | sim | sim | não | não | não |
| Alerta global | novo + pronto sem dono | idem | idem | novo + aceito | mesa nova/pronta dele/sem dono | delivery novo/pronto dele/sem dono |

## Testes

- `npm run typecheck`: limpo.
- `npm run build`: limpo (rota nova `/api/manager/order-alerts`).
- `npm run test:isolation`: **213 passaram, 3 pulados** (live) —
  14 novos em `tests/isolation/prioridade-operacao.test.ts`:
  relevância do alerta por função, garçom aceita mesa e não
  delivery, entregador aceita delivery e não mesa, cozinha avança
  sem cancelar/concluir mesa-delivery, cancelamento restrito a
  dono/gerente/atendente, badge/contagem por função, dispensa não
  apaga e volta em 60s, próximo passo, e fiação estática (actions
  conferem no servidor, alerta no layout, fila completa). 1
  expectativa antiga atualizada (cozinha agora usa a matriz nova).
- Adaptador Cloudflare (`@cloudflare/next-on-pages`) em cópia
  `scratch-prioridade`: **exit 0**, cópia apagada. (Primeira tentativa
  em `/tmp` estourou o tmpfs de 512 MB da VM; refeita no workspace.)
- Smoke local: `/` 200, `/manager/login` 200,
  `/manager/orders|waiter|courier|kitchen` 307 sem sessão,
  `/api/manager/order-alerts` 401 sem sessão.
- Não testado ao vivo: alerta em aba real, som/vibração no celular,
  aceite do garçom e chamar atenção — exigem deploy + teste dele.

## Roteiro de teste no celular (depois do deploy aprovado)

1. **Garçom em outra aba:** entra como garçom, abre **Avisos** (ou
   fica na tela Garçom) e faz um pedido de mesa pelo QR em outro
   aparelho/aba. O alerta vermelho tem que abrir por cima, apitando,
   com **Aceitar pedido da mesa**. Aceita e confere que o pedido vai
   para "aceito" e aparece na fila das mesas acompanhando o preparo.
2. **Dispensa:** repete, toca **Agora não** — o badge em Pedidos
   continua e o alerta volta em ~1 minuto se ninguém aceitar.
3. **Dono em outra aba:** entra como dono, abre **Financeiro** e faz
   um pedido qualquer. O alerta abre por cima do Financeiro com
   Aceitar; o badge de Pedidos mostra a pendência.
4. **Cozinha:** aceita/prepara/marca pronto. Com o garçom
   **Disponível** em qualquer aba, o alerta de atribuição chama ele;
   aceita, indo levar, entregue. Com o garçom em outra aba que não a
   dele, o alerta global mostra a ação; na tela Garçom, quem domina
   é o alerta em tela cheia de sempre (sem som duplicado).
5. **Delivery com entregador:** entra como entregador disponível,
   fica em Avisos, faz um pedido delivery. Alerta abre, aceita o
   delivery; cozinha marca pronto; entregador retira/sai e marca
   entregue vendo endereço e telefone na fila.
6. **Chamar atenção:** com pedido de mesa aceito/preparando, garçom
   toca **Chamar atenção da cozinha**; cozinha/atendente/dono veem o
   aviso no sino. Tocar de novo em menos de 5 min não duplica.
7. **Travas:** como garçom, tenta operar um delivery em Pedidos —
   não há botão; como cozinha, não há Cancelar nem concluir mesa.

## Limites honestos

- Aba fechada ou navegador encerrado não apita: o alerta global é
  polling com o Manager aberto/instalado. Push continua sendo a
  camada preparada pendente de chaves VAPID.
- Som depende da preferência ligada e do primeiro toque que libera
  o áudio (autoplay do navegador); vibração e visual funcionam sem
  som. Site não bloqueia outros aplicativos nem fura ligação.
- Polling de 8s: o alerta pode levar até ~8s para aparecer depois
  do pedido (mesmo ritmo das telas de operação atuais).
- Aceitar pelo garçom/entregador confirma o pedido, mas quem começa
  o preparo é a cozinha; se a cozinha não estiver olhando, o alerta
  dela (novo/aceito) e o "chamar atenção" são o caminho.

## Arquivos

Novos: `src/modules/orders/operation.ts`,
`src/modules/orders/components/GlobalOrderAlert.tsx`,
`src/app/api/manager/order-alerts/route.ts`,
`tests/isolation/prioridade-operacao.test.ts`, este relatório.
Alterados: `src/app/(manager)/layout.tsx` (alerta + badge),
`src/app/(manager)/manager/orders/actions.ts` (ação única com trava
no servidor) e `page.tsx` (botões por função + próximo passo),
`src/app/(manager)/manager/kitchen/actions.ts` e `page.tsx`,
`src/modules/team/components/DeliveryScreen.tsx` (fila completa),
`src/modules/team/service.ts` (chamar atenção + trava de tipo),
`src/modules/notifications/service.ts` (`notifyRoles`),
`tests/isolation/equipe-operacao.test.ts` (1 expectativa),
`docs/architecture/decisoes.md`, `package.json`/`package-lock.json`
0.13.0.
