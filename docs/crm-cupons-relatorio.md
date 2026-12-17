# CRM leve + cupons — relatório (2026-12-17, v0.37.0, local)

Construído localmente, sem push/deploy e sem migration aplicada.
Origem: `docs/mapa-funcionalidades-apis-gratuitas-2026-12-17.md` (P2 crescimento).

## O que entrou

### Cupons editáveis (migration `0027_crm_cupons.sql`)
- Tabela `coupons` por tenant: código único (normalizado maiúsculo), descrição,
  tipo % ou valor fixo, pedido mínimo sobre o subtotal, início/fim de validade,
  limite total de usos, limite por cliente, ativo/inativo, exclusão lógica.
  CRUD na tela **Clientes** (dono/gerente; atendente só lê), com contagem de usos.
- **Desconto sempre no servidor**: cliente manda só o código
  (`couponCode` no schema; qualquer desconto/total enviado é descartado).
  Preview em `POST /api/coupons/preview` (rate limit 30/10min por IP) valida
  sem reservar; ao fechar, `createOrder` precifica do banco e chama a RPC
  `claim_coupon`, que **trava a linha do cupom** (`for update`), conta usos
  confirmados + reservas vivas e insere a reserva — dois checkouts
  simultâneos nunca passam do limite total nem do por-cliente.
- Reserva sem pedido expira em 15 min (limpa na próxima reserva do cupom);
  pedido criado liga a reserva (`redeemed`); insert que falha, corrida de
  idempotência e **cancelamento (cliente ou restaurante) devolvem o uso**.
- Desconto sobre o **subtotal** (taxa de entrega fora); mínimo do cupom e
  mínimo do restaurante/zona continuam sobre o subtotal.
- `orders.coupon_id/coupon_code` (snapshot) + `discount_cents`;
  `total_cents = subtotal - desconto + taxa` — caixa, financeiro e receita
  seguem somando `total_cents`, sem quebrar total existente. Desconto aparece
  no checkout, acompanhamento do cliente, detalhe do pedido, cupom térmico,
  fechamento de caixa (total de descontos do período) e CSV (colunas
  Cupom/Desconto).
- Anon nunca lê cupons (sem grant/policy): código não é enumerável;
  RPC só `service_role` (revoke de public/anon/authenticated).
- Deploy antes da 0027 com cupom no carrinho: recusa com mensagem clara e
  solta a reserva — nunca fecha sem o desconto em silêncio. Sem cupom, o
  fluxo legado continua igual.

### CRM leve (tela `/manager/customers`, menu Clientes, back-office)
- Clientes agregados de **pedidos reais** (leitura exaustiva): identidade por
  telefone (dígitos) ou nome normalizado; pedido anônimo não vira cliente.
  Cancelado não conta; total/ticket só de concluídos.
- Por cliente: pedidos, total, ticket, último pedido e há quantos dias,
  segmento **novo / recorrente (2+) / sumido** com limiar editável
  (`crm_settings.gone_days`, padrão 30). Sumidos primeiro na lista.
- Busca por nome/telefone + filtro de segmento (formulário GET, URL
  compartilhável). Telefone só nesta tela, para a equipe do tenant (RLS).
- **WhatsApp assistido**: botão abre `wa.me` com modelo editável
  (`crm_settings.whatsapp_template`, `{nome}` = primeiro nome); quem envia
  é o dono. Nada automático, nenhuma API não oficial.

## Arquivos
- Novos: `supabase/migrations/0027_crm_cupons.sql`,
  `src/modules/crm/{calc,schemas,service}.ts`,
  `src/app/(manager)/manager/customers/{page,actions}.tsx/ts`,
  `src/app/api/coupons/preview/route.ts`, `tests/isolation/crm-cupons.test.ts`.
- Alterados: orders (types/schemas/service/OrderCart/OrderTracking/ReceiptPrint),
  finance (calc/service/export + página caixa), roles/nav-groups/ManagerNav,
  rate-limit, orders page (detalhe), `package.json` 0.37.0,
  3 testes estáticos atualizados (versão, cabeçalho CSV, fixture de pedido).

## Verificação real
- 12 testes novos; suíte completa **675 passed / 3 skipped** (52 arquivos).
- `tsc --noEmit` limpo; `next build` OK (rota `/manager/customers` e
  `/api/coupons/preview` no build; `/menu` segue ~196 kB first load).

## Limites honestos
- Limite por cliente usa telefone ou nome digitado — quem troca de
  telefone/nome contorna; é barreira prática, não identidade verificada.
  Cupom com limite por cliente exige nome/telefone no checkout.
- Preview é foto do momento: se o limite acabar entre aplicar e fechar,
  o fechamento recusa com a mensagem da RPC (cliente remove o cupom).
- Se ligar a reserva ao pedido falhar após o insert, a reserva expira em
  15 min e aquele uso pode não contar no limite (pedido já gravado com
  desconto; janela pequena e declarada).
- CRM lê o histórico inteiro de pedidos a cada abertura (exaustivo, sem
  teto silencioso): restaurante com dezenas de milhares de pedidos fica
  mais lento; agregação SQL é otimização futura sem mudar número.
- Sem pontos/fidelidade, sem cupom por produto/categoria, sem frete grátis
  como tipo — só % e valor fixo sobre o subtotal, como pedido.
- Validade digitada é interpretada em America/Sao_Paulo (-03 fixo).

## Publicação (gate do Dayvidson)
1. Aplicar a **0027 antes do deploy** (SQL Editor do projeto
   katagrowth-food, query nomeada "0027") — o código lê tabelas/colunas novas.
2. Push snapshot dos arquivos do sprint + deploy Cloudflare.
3. Teste no aparelho: criar cupom 10% com limite 1 por cliente, aplicar no
   checkout (preview + total), fechar pedido, conferir desconto no painel/
   térmico/caixa/CSV, tentar reusar (deve recusar), cancelar e reusar
   (deve liberar), tela Clientes com segmento/busca/WhatsApp.
