# KataGrowth — Equipe e Operacao (relatorio de abertura)

Ideia do Dayvidson (2026-12-16 01:52): o dono cadastra funcionarios
com funcao; cada funcao tem sua tela; pedido pronto e atribuido
automaticamente a quem esta disponivel. Construido local, versao
0.11.0. Nada publicado ainda: falta aprovacao, push/deploy e a
migration 0020 no banco (ordem no fim).

## Como funciona cada tela

- **Equipe** (`/manager/team`, dono/gerente): cadastra funcionario
  com nome, e-mail e funcao (garcom, cozinha, entregador, gerente,
  atendente). Mostra status (convite pendente/ativo/desativado) e
  disponibilidade. Edita nome/funcao, desativa/reativa, remove
  convite pendente. Gerente nao mexe em dono; o ultimo dono ativo
  nao pode ser desativado nem rebaixado.
- **Como o funcionario entra**: ele abre `/manager/signup`, cria a
  conta com o MESMO e-mail do convite e uma senha dele (o dono nunca
  ve nem define essa senha) e cai direto na tela da funcao dele. Se
  ja tiver conta, basta entrar pelo login normal: o convite ativa
  sozinho. Se o Supabase pedir confirmacao por e-mail, ele confirma
  pelo link e entra. Quem entra sem convite ve o aviso de pedir o
  cadastro ao dono.
- **Cozinha** (`/manager/kitchen`): painel grande para TV/notebook,
  colunas Novos -> Preparando -> Prontos, tipo em destaque
  (MESA N / DELIVERY / RETIRADA), itens, observacoes, tempo
  decorrido, som de pedido novo (mesma preferencia persistente de
  Pedidos) e atualizacao a cada 8s. Botoes conforme o fluxo do dono
  (abaixo). Marcar **Pronto** dispara a atribuicao automatica.
  Retirada pronta: botao "Entregue no balcao" conclui.
- **Garcom** (`/manager/waiter`) e **Entregas** (`/manager/courier`):
  disponibilidade em um toque (Disponivel/Ocupado/Offline), minhas
  entregas com mesa ou endereco/telefone, itens e pagamento.
  **Indo levar/entregar** marca ocupado (o sistema nao apita outro
  pedido para ele) e registra a saida; **Entregue** conclui o pedido
  e volta a disponivel. Nova atribuicao apita e pisca na tela aberta.
  Pedidos prontos aguardando aparecem para pegar manualmente.
- **Pedidos** (dono/gerente/atendente): filtro Prontos, quem foi
  atribuido ou "aguardando garcom/entregador", reatribuicao manual,
  aviso de mesa escolhida manualmente pelo cliente, conclusao direta
  continua possivel.
- **Configuracoes > Operacao da equipe** (dono/gerente):
  atribuicao automatica ligada/desligada; fluxo da cozinha manual
  (aceitar -> preparando -> pronto) ou automatico (aceitou, ja esta
  preparando); maximo de entregas simultaneas por pessoa: 1 ou 2.

## Atribuicao automatica (a mecanica)

Ao ficar pronto: mesa vai para um garcom, delivery para um
entregador, retirada avisa o cliente "pronto para retirada no
balcao". Escolha justa, nao sorteio puro: entre ativos e
DISPONIVEIS da funcao certa, quem tem menos entregas ativas; empate,
quem espera ha mais tempo sem receber. Ocupado/offline nao recebe.
Se ninguem estiver disponivel, o pedido fica "aguardando" visivel
para o dono e e atribuido sozinho quando alguem ficar disponivel ou
concluir uma entrega. Segundo pedido simultaneo (levar dois juntos)
so com a configuracao em 2: automatico se a pessoa ainda estiver
disponivel, ou ela aceita na tela em "Pegar este pedido". Dono pode
reatribuir manualmente em Pedidos a qualquer momento antes da saida.

Status novo: received -> accepted -> preparing -> **ready** ->
completed (+cancelled). O acompanhamento do cliente mostra "pronto"
por modo: retirada "pronto para retirada no balcao"; mesa "a caminho
da sua mesa" quando o garcom saiu; delivery "saiu para entrega".
Financeiro continua contando so pedidos concluidos.

## Cliente troca de modo sem perder nada

No checkout, Delivery / Retirada / Na mesa sao alternaveis a qualquer
momento: carrinho, nome, telefone e endereco ficam. "Na mesa" sem QR
mostra a lista de mesas ativas do restaurante para escolher; esse
pedido chega marcado **"mesa escolhida manualmente — confira"**.
Com QR, o token continua validado como antes. A taxa de entrega
aparece so no delivery e o total e sempre recalculado no servidor.

## Acesso por funcao

Garcom ve Pedidos + Garcom; cozinha ve Pedidos + Cozinha;
entregador ve Pedidos + Entregas; dono/gerente veem tudo; atendente
(staff) mantem o comportamento atual. A trava e no servidor (layout
e cada acao validam a funcao), nao so menu escondido. Isolamento por
restaurante em tudo: atribuicao, equipe e telas so enxergam o
proprio tenant. Escrita de equipe/disponibilidade/atribuicao passa
pelo servidor apos validar a funcao — a RLS de tenant_members
continua so-leitura para membros, para ninguem promover a propria
funcao direto pela API.

## Migration 0020 e ordem de aplicacao

Arquivo: `supabase/migrations/0020_equipe_operacao.sql`, idempotente.
**Aplicar em duas partes** (valor novo de enum nao pode ser usado na
mesma transacao em que foi criado):

1. Se a **0019** ainda nao foi aplicada, aplicar ela antes.
2. **Parte 1 da 0020** (so os `alter type`: waiter/kitchen/courier e
   ready), Run, esperar Success.
3. **Parte 2 da 0020** (colunas, operation_settings, policies,
   grants, view de mesas), Run, esperar Success.

Salvar no SQL Editor como **0020 — equipe e operacao (parte 1)** e
**0020 — equipe e operacao (parte 2)**. O codigo tolera deploy antes
da migration (telas antigas seguem; equipe/atribuicao pedem a 0020),
mas o fluxo completo so funciona com ela aplicada.

## Limites honestos

- Sem aviso com a aba fechada: apito e tela aberta (sem push nesta
  versao). Presenca e manual: se a pessoa esquecer "Disponivel" e
  for embora, o sistema atribui para ela — dono reatribui em Pedidos.
- Som precisa de um toque/clique na tela para o navegador liberar.
- Mesa manual depende do cliente escolher certo; por isso o aviso
  de conferir no pedido.
- Convite nao envia e-mail automaticamente: o dono passa o link de
  cadastro ao funcionario (WhatsApp etc.).
- Nao testado ao vivo ainda: cadastro de funcionario, atribuicao e
  telas de operacao precisam do deploy + 0020 + teste no aparelho.

## Testes rodados (local)

- typecheck limpo; build limpo (rotas novas: team, kitchen, waiter,
  courier, signup).
- `test:isolation`: **172 passaram, 3 pulados** (live). Novos em
  `equipe-operacao.test.ts`: fila justa e so disponiveis, ocupado nao
  recebe, segundo simultaneo conforme config, acesso por funcao,
  status ready e compatibilidade, troca de modo preserva itens e
  recalcula taxa, mesa manual valida tenant, convite normaliza
  e-mail, migration 0020 estatica (duas partes, RLS, grants, anon sem
  equipe/pedidos).
- Adaptador Cloudflare em copia `scratch-equipe`: exit 0, copia
  apagada.
- Smoke local: `/`, login e signup 200; team/kitchen/waiter/courier/
  orders 307 para login sem sessao; acompanhamento 200.

## Roteiro de teste (depois de deploy + 0020)

Com 2 garcons ficticios seus, em abas/navegadores diferentes:

1. Em Equipe, cadastre Garcom Um e Garcom Dois com e-mails seus de
   teste. Em janela anonima, crie a conta de cada um em
   `/manager/signup` com o mesmo e-mail: cada um cai na tela Garcom.
2. Nos dois, toque **Disponivel**. Faca um pedido de mesa pelo QR da
   Mesa 1 e outro escolhendo a mesa manualmente no checkout.
3. Na Cozinha (sua conta), aceite, prepare e marque Pronto nos dois:
   um vai para cada garcom, com apito na tela deles.
4. Garcom Um toca **Indo levar** (fica ocupado). Faca um terceiro
   pedido de mesa e marque pronto: vai para o Garcom Dois ou fica
   aguardando — nunca para o ocupado. Ele toca **Entregue** e volta
   a disponivel; o acompanhamento do cliente mostra a caminho e
   depois conclui com avaliacao.
5. Delivery: cadastre um entregador ficticio, pedido delivery,
   pronto atribui a ele; Indo entregar -> Entregue. Retirada: pronto
   mostra "pronto para retirada no balcao" no celular do cliente.
6. Troca de modo: monte carrinho delivery com endereco, troque para
   Na mesa (itens e dados ficam, taxa some), volte para Delivery
   (taxa volta) e finalize.
7. Configuracoes: fluxo automatico (aceitar ja prepara), simultaneas
   2 (segundo pedido para quem esta disponivel) e auto-atribuicao
   desligada (pronto fica aguardando e voce reatribui na mao).

## Arquivos principais

Novos: `src/modules/team/` (types, assignment, schemas, service,
DeliveryScreen, OperationAutoRefresh), paginas team/kitchen/waiter/
courier/signup, `supabase/migrations/0020_equipe_operacao.sql`,
`tests/isolation/equipe-operacao.test.ts`.
Alterados: roles/layout/middleware (acesso por funcao), auth do
Manager (convite ativa, inativo nao entra), pedidos (ready, mesa
manual, reatribuicao), checkout/acompanhamento do cliente,
configuracoes (operacao), financeiro (status ready), decisoes.md,
versao 0.11.0.
