# Rebrand fase 1 — tokens + Cozinha + Dashboard (2026-12-16)

Ordem do Dayvidson: primeiro tokens/design system + protótipo
responsivo de Cozinha e Dashboard + claro/escuro persistente; só
depois da aprovação dele, fase 2 nas demais telas. Sem push/deploy/
migration nesta fase. Versão 0.23.0.

## O que entrou

1. **Design system** (`docs/design-system-katagrowth.md`): tokens
   semânticos claro/escuro (creme, branco, verde folha, status
   Novo/Preparando/Pronto/Atrasado), tipografia, raios, sombra,
   foco/hover/ativo/desabilitado e componentes base
   (StatusChip, CounterPill, SegmentedTabs, MetricCard) prontos
   para a fase 2. Contraste AA medido nos dois temas e travado
   em teste.
2. **Tema claro/escuro persistente**: botão no cabeçalho mobile e
   na sidebar, salvo no aparelho, aplicado antes da pintura (sem
   piscar), primeira vez segue o sistema.
3. **Cozinha redesenhada**: segue o tema (fim do painel preto e do
   banner amarelo saturado), cabeçalho compacto, som em toggle
   discreto dentro de card, contadores compactos
   novos·preparando·prontos, fluxo Aceitar→preparando→pronto,
   estados vazios leves tracejados, colunas lado a lado em
   tablet/desktop/TV (md+) e empilhadas legíveis no celular,
   itens grandes, espera colorida por status (novo/atrasado).
   Alertas, polling leve e ações intactos.
4. **Dashboard/Visão Geral**: abas Hoje/Semana/Mês/Ano sobre dado
   real do tenant, cards de faturamento/pedidos/ticket médio/
   abertos, gráfico de barras (hoje por bloco de 3h, semana/mês
   por dia, ano por mês), vendas por canal Mesa/Delivery/Retirada
   com % (Comanda/Balcão não existem no modelo — não inventados),
   taxas de entrega reais, custo/resultado só de lançamentos do
   Financeiro com aviso honesto sem despesa lançada, mais vendidos
   do período, pendências e abertos preservados. Receita só de
   pedidos concluídos; estado vazio honesto.

## Mapeado para a fase 2 (após aprovação)

Pedidos Ativos em abas Mesas/Comandas/Delivery com grade de mesas
e cronômetro, lista de delivery com Rápido/+ Novo e botão central,
modal Forma de Pagar (Pix/cartão/dinheiro/desconto), menu Mais
agrupado (Financeiro/Administração/Gestão), Avisos no novo visual
e cupom térmico 58/80mm. Comandas, caixa, estoque, fiados,
desconto e impressão térmica **não existem hoje** no modelo —
entram como decisão de produto dele, sem botão morto nesta fase.

## Testes

typecheck limpo; build limpo; `test:isolation` verde (ver resumo
da entrega) com testes novos de tokens/contraste claro+escuro,
tema persistente, cozinha sem bloco preto/banner e dashboard
período/canal só dado real. Expectativas antigas do painel escuro
da cozinha atualizadas só onde o rebrand foi intencional.
Adaptador Cloudflare em cópia scratch-rebrand e smoke local no
resumo da entrega.

## Critérios de aprovação dele

No celular, tablet e desktop: alternar claro/escuro e recarregar
(sem piscar, preferência mantida); Cozinha legível nos dois temas,
sem bloco preto nem banner saturado, colunas lado a lado no
tablet; Dashboard trocando Hoje/Semana/Mês/Ano com números reais,
gráfico e canais coerentes; nenhuma tela rolando para o lado.
Aprovado isso, fase 2 aplica nas demais telas.
