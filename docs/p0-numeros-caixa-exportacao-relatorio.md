# P0 — Números confiáveis + caixa + exportação (v0.33.0, local)

Construído localmente em 2026-12-17, sem push/deploy, sem migration aplicada.

## Rota escolhida e por quê
Paginação exaustiva (`.range()` página a página até esgotar) em vez de RPC de agregação:
soma tudo sem depender da ordem migration→deploy e mantém o cálculo no `calc.ts` já
testado. RPC pode entrar depois como otimização, sem mudar número. Migration 0023 só
adiciona índices compostos parciais (idempotente, nenhum grant novo, nada para anon).

## O que mudou
- `src/lib/supabase/paginate.ts` (novo): `fetchAllPages` — erro no meio lança, nunca
  devolve soma parcial como total; `chunkIds` para `.in(...)`.
- Financeiro: fim dos 40 dias / teto 2.000 pedidos / 1.000 lançamentos. Leitura do
  intervalo exato (união período ∪ mês da meta). Períodos novos: **Ano atual** e
  **Personalizado** (datas validadas no servidor; gráfico agrupa por mês se > 62 dias).
- Dashboard: fim do teto de 5.000 pedidos do período (ano soma tudo) e dos 5.000
  lançamentos. Só a lista de abertos exibida tem teto, com total exato + "e mais N".
- Fechamento de caixa no Financeiro: receita de concluídos por Pix / Dinheiro /
  Cartão / Não informado-outro, com pedidos, % e total conferindo com a receita;
  fechamento por dia em detalhes. `payment_method` real (pix/cash/card/null).
- Exportação: botões no Financeiro — CSV de pedidos e de lançamentos do período
  (`;` + BOM + vírgula decimal) e relatório imprimível (`/manager/finance/print`,
  imprimir/salvar PDF pelo navegador, sem biblioteca nova). Rota de exportação exige
  sessão do Manager; tenant sempre da sessão.
- Lista de lançamentos avisa quando mostra só os 50 mais recentes (CSV traz todos).

## Testes
- Novos: `tests/isolation/p0-caixa-exportacao.test.ts` (9 testes).
- Suíte completa: 632 passed / 3 skipped (49 arquivos, 1 skipped).
- Typecheck limpo; build OK com rotas `/manager/finance/export` e `/print`.

## Riscos / limites honestos
- Volume muito alto (ano com dezenas de milhares de pedidos) = consulta mais lenta e
  mais memória no servidor; número continua certo. Índices da 0023 mitigam.
- Crédito/débito seguem gravando `card` (limite atual do banco) — caixa mostra "Cartão"
  junto; separar exige migration de coluna (decisão pendente já conhecida).
- "Não informado / outro" inclui pedido sem forma registrada e o "outro" do balcão.
- Exportação CSV de ano inteiro pode ser arquivo grande; sem teto por decisão do P0.

## Para publicar (gate do Dayvidson)
1. Aplicar `supabase/migrations/0023_p0_numeros_confiaveis.sql` no SQL Editor
   (pode ser antes ou depois do deploy; só índices).
2. Push/deploy pelo fluxo snapshot usual.
3. Teste no aparelho: Financeiro ano/personalizado, caixa conferindo, CSV abrindo no
   Excel/planilha, relatório imprimindo.
