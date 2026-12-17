# P2 — Contas a pagar/receber + Fluxo de caixa 30 dias (v0.35.0, local)

Construído localmente em 2026-12-17, sem push/deploy, sem migration aplicada.
Próximo sprint da fila após P0 (0023) e P1 (0024, v0.34.0 ao vivo).

## O que mudou

### Migration 0025 (local, NÃO aplicada)
`supabase/migrations/0025_contas_fluxo30d.sql` em `finance_entries`:
- `due_date date` — vencimento; backfill = `entry_date`, depois NOT NULL.
- `paid_at timestamptz` nullable — realizado em; backfill = `entry_date`
  ao meio-dia UTC.
- Índice `(tenant_id, due_date, id)` parcial (`deleted_at is null`).
- Backfill roda **só dentro do bloco que cria a coluna**: reaplicar o
  arquivo depois não transforma previsto legítimo em realizado.
- Grants: só repete authenticated/service_role (a tabela já tinha, 0018).
  Nada para anon. RLS de tenant intocado.

### Semântica (a mesma frase está na tela)
- `paid_at` nulo = **previsto/aberto** (conta a pagar ou a receber).
- `paid_at` preenchido = **realizado** (já foi pago/recebido).
- **Saldo projetado = saldo realizado atual + previstos até cada
  vencimento.** Saldo realizado atual = receita de pedidos concluídos
  + lançamentos pagos, de **todo o histórico** (leitura exaustiva sem
  teto, separada da janela do período).
- Cards existentes continuam **realizado**: previsto nunca soma neles.
  Como o backfill marca tudo que existia como realizado, nenhum total
  histórico muda (teste trava isso).

### Tela do Financeiro
- Formulário de lançamento (novo e edição): campo **Vencimento**
  (padrão = data do lançamento) e checkbox **"Já foi pago/recebido"**
  marcado por padrão — comportamento atual preservado; desmarcado =
  previsto. Alvo ≥44px, tokens `--kg-*`, sem rolagem lateral.
- Seção **"Fluxo dos próximos 30 dias"**: total previsto a receber,
  total previsto a pagar, saldo previsto do período e saldo projetado
  ao fim da janela; lista ordenada por vencimento (vencidos abertos
  primeiro, selo **"Vencido"**), cada item com o saldo projetado logo
  após aquele vencimento. Janela = vencidos + hoje..hoje+30; previsto
  além disso fica fora da seção (declarado na tela).
- Lançamentos recentes: selos "Previsto"/"Vencido" + data de
  vencimento quando previsto.
- CSV de lançamentos: colunas novas no fim — Vencimento, Situação
  (Previsto/Realizado).

### Código
- `src/modules/finance/calc.ts`: `isRealized`, `effectiveDueDate`,
  `cashFlowProjection` (agrupa por vencimento, vencido, saldo
  projetado por item e por dia); `summarizeFinance` só soma realizados.
- `src/modules/finance/service.ts`: schema com `due_date`/`paid_at`,
  padrões na escrita (sem vencimento = data do lançamento; sem
  `paid_at` = realizado ao meio-dia UTC), `listPendingEntries`,
  `listRealizedEntriesNetCents`, `listCompletedOrdersTotalCents`.
- Actions/página/export: checkbox + vencimento ligados de ponta a ponta.
- `package.json` (+ lock) 0.35.0; teste de versão atualizado;
  `docs/architecture/decisoes.md` com seção P2.

## Limites honestos
- **Recorrência ficou FORA** (aluguel/conta mensal automática): próximo
  passo, sprint próprio com a regra de gerar previstos futuros.
- Marcar "já foi pago" grava a realização na **data do lançamento**
  (meio-dia), não no instante do clique — a data do lançamento é
  editável e é ela que os relatórios usam; não há campo separado de
  "data de pagamento" nesta sprint.
- Saldo realizado atual soma **todo o histórico** a cada abertura do
  Financeiro (paginação exaustiva, sem teto). Em restaurante pequeno
  é rápido; com volume muito alto, um índice/RPC de agregação entra
  depois sem mudar número nenhum (mesmo raciocínio do P0).
- Previsto com vencimento além de 30 dias existe no lançamento, mas
  não aparece nesta seção até entrar na janela.
- O relatório para imprimir/PDF não ganhou a seção de fluxo nesta
  sprint (só a tela e o CSV).

## Testes reais
- Novos: 10 testes em `tests/isolation/p2-contas-fluxo30d.test.ts`
  (previsto×realizado, previsto fora do realizado, legado intacto,
  schema, agrupamento por vencimento, vencido, saldo projetado,
  janela de 30 dias, migration estática, tela/serviço).
- Suíte completa: **650 passed / 3 skipped** (51 arquivos, 1 skipped).
- Typecheck limpo; `next build` OK; adaptador Cloudflare
  (`@cloudflare/next-on-pages`) em cópia scratch: **exit 0** (cópia
  apagada depois).

## Para publicar (gate do Dayvidson)
1. Aplicar `supabase/migrations/0025_contas_fluxo30d.sql` inteira no
   SQL Editor (projeto katagrowth-food) **ANTES** do deploy — o código
   lê `due_date`/`paid_at`; deploy antes = erro de coluna no
   Financeiro. O backfill não muda nenhum total.
2. Push/deploy pelo fluxo snapshot usual.
3. Teste no aparelho (roteiro):
   - Financeiro → conferir que os cards de realizado estão iguais a
     antes (histórico intacto).
   - Novo lançamento: despesa com vencimento em 10 dias, **desmarcar**
     "Já foi pago/recebido" → aparece "Previsto" na lista e na seção
     Fluxo, sem entrar nos cards de realizado.
   - Lançar outra receita prevista vencendo antes (ontem) → selo
     "Vencido" e saldo projetado andando item a item.
   - Editar o previsto marcando "Já foi pago/recebido" → sai do fluxo
     e entra no realizado do período.
   - Conferir no celular: sem rolagem lateral, textos legíveis.
