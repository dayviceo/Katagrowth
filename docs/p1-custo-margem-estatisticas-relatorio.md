# P1 — Custo/margem por prato + Estatísticas inteligente (v0.34.0, local)

Construído localmente em 2026-12-17, sem push/deploy, sem migration aplicada.

## Decisão de escopo (limite declarado)
Ficha técnica completa (insumos + receita por prato) NÃO entrou: é sprint
próprio com UI de insumos editáveis. Entrou o custo direto editável por
produto, que é a base que a ficha vai alimentar depois. Nada de tabela
órfã sem tela.

## 1. Custo e margem
- Migration `0024_p1_custo_margem.sql`: `products.cost_cents` nullable
  (null = não cadastrado, nunca inventado), `finance_settings.
  low_margin_threshold_percent` (padrão 20, configurável), índice em
  `order_status_history`. Grants authenticated/service_role completos;
  nada para anon. Custo é dado interno — nenhuma tela pública lê a coluna
  (verificado por busca no código).
- Cardápio: campo "Custo do prato (R$, opcional)" na criação e na edição;
  lista mostra margem R$ e %, "⚠ Margem baixa" abaixo do limiar, "⚠ No
  vermelho" se custo > preço, e "Custo não cadastrado — margem
  desconhecida" quando null.
- Financeiro: card CMV do período — só pedidos concluídos, só itens com
  custo conhecido, com cobertura % explícita ("X% da receita de itens tem
  custo cadastrado; o restante fica fora"). Usa o custo ATUAL do cadastro
  (não congelado na venda — declarado na tela). Limiar de margem baixa
  editável no mesmo card.
- `src/modules/finance/margin.ts`: `dishMargin` + `summarizeCmv` puros.

## 2. Estatísticas inteligente (/manager/stats)
Substitui as contagens mortas. Períodos iguais ao Financeiro (hoje/7/30/
mês/ano/personalizado), leitura exaustiva sem teto:
- KPIs com comparação vs. período anterior de mesma duração (receita,
  pedidos, ticket; delta sem base = "sem base", nunca % inventado).
- Horário de pico: heatmap dia×hora em tabela/CSS próprio (sem biblioteca
  nova), com pico destacado e leitura acionável.
- Tempos: preparo médio (preparing/accepted/criado → ready/concluído) e
  entrega média (ready → completed no delivery), sempre com tamanho da
  amostra; sem registro = "dados insuficientes".
- Cancelamentos: quantidade, %, quem cancelou e motivos reais.
- Avaliação média + comparação, notas baixas recentes (1–2★) com comentário.
- Giro de mesa: pedidos concluídos por mesa usada.
- Período sem pedidos: estado vazio honesto, nenhum número.

## Arquivos
Novos: migration 0024, `src/modules/finance/margin.ts`,
`src/modules/stats/{calc,service}.ts`, `tests/isolation/p1-custo-estatisticas.test.ts`.
Alterados: catálogo (types/schemas/service/actions/páginas), financeiro
(calc/service/actions/página), stats/page.tsx (reescrita), package.json
0.34.0, teste de versão atualizado.

## Testes reais
- Novos: 8 testes (margem, CMV/cobertura, stats vazio/pico/tempos/
  cancelamento/nota/giro, período anterior, migration estática).
- Suíte completa: **640 passed / 3 skipped** (49 arquivos, 1 skipped).
- Typecheck limpo; build OK.

## Limites honestos
- CMV usa custo atual, não o da época da venda; adicional não tem custo
  (entra na receita coberta, sem custo correspondente — CMV levemente
  otimista quando há adicional pago; declarar se incomodar).
- Tempo de preparo depende de a operação marcar "pronto"; sem isso, a
  base encolhe e a tela diz a amostra.
- Heatmap conta pedidos criados (inclui cancelados) — é demanda, não venda.
- Ficha técnica/insumos, estoque e custo de adicional ficam para depois.

## Para publicar (gate do Dayvidson)
1. Aplicar `supabase/migrations/0024_p1_custo_margem.sql` no SQL Editor
   **ANTES** do deploy (o código lê `cost_cents`; deploy antes = erro no
   Cardápio/Financeiro).
2. Push/deploy pelo fluxo snapshot usual.
3. Teste no aparelho: cadastrar custo num prato → margem no Cardápio;
   limiar no Financeiro; CMV com cobertura; Estatísticas em 30 dias
   (heatmap, tempos, cancelamentos, notas) e período vazio.
