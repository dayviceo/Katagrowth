# Design system KataGrowth — rebrand fase 1 (2026-12-16)

Direção das referências do Dayvidson: fundo creme suave, cards brancos
arredondados com borda e sombra sutil, tipografia escura de alto
contraste, verde folha como primária de ação/ativo, amarelo/laranja
só em status e gráfico. Densidade funcional de PDV sem poluição.
Tokens semânticos em `src/app/globals.css` (`--kg-*`), tema claro e
escuro; componentes base em `src/components/ui/design-system.tsx`
(StatusChip, CounterPill, SegmentedTabs, MetricCard), Button/Card/
Badge/Input existentes reaproveitando os tokens.

## Tokens principais

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--kg-bg` | #f7f4ec | #101613 | fundo da página |
| `--kg-surface` | #ffffff | #1a211d | cards |
| `--kg-surface-2` | #f3efe4 | #222b26 | superfícies secundárias |
| `--kg-text` | #17211c | #f2f5f0 | texto principal |
| `--kg-muted` | #43544b | #c3cec6 | texto de apoio |
| `--kg-faint` | #52645a | #a7b8ad | placeholder/secundário |
| `--kg-border` | #ddd8c8 | #33413a | bordas |
| `--kg-primary` | #146c3e | #7fbc97 | ação/ativo |
| `--kg-on-primary` | #ffffff | #0e1511 | texto sobre primária |
| `--kg-primary-soft` | #e3f2e7 | #173626 | destaque suave |
| `--kg-chart` / `--kg-chart-alt` | #1d7f4c / #f2a65a | #7fbc97 / #f2a65a | gráfico |
| raios | `--kg-radius` 16px, `--kg-radius-lg` 20px | idem | cards/controles |
| sombra | suave quente | suave escura | `--kg-shadow` |

Status semânticos (fundo/texto): Novo #fdf0d5/#7a4a00 (escuro
#3a2c10/#ffd98a), Preparando #ffedd5/#9a3412 (#3d2115/#ffb59d),
Pronto #e3f2e7/#146c3e (#173626/#9fd8b4), Atrasado #fdecea/#b42318
(#3d1a16/#ffb4ab).

Tipografia: system-ui (sem fonte externa, rápido no celular),
títulos 21–28px extrabold, métricas 26–36px tabular, corpo 15–16px,
alvos de toque ≥44px, foco visível com `--kg-focus`, estados
hover/ativo/desabilitado nos componentes base.

## Contraste medido (WCAG)

Claro: texto/fundo 15,0:1 · texto/card 16,5:1 · apoio/card 8,1:1 ·
secundário/card 6,3:1 · branco/primária 6,5:1 · Novo 6,6:1 ·
Preparando 6,4:1 · Pronto 5,6:1 · Atrasado 5,8:1.
Escuro: texto/fundo 16,7:1 · apoio/card 10,1:1 · secundário/card
7,9:1 · texto escuro/primária 8,4:1 · Novo 10,0:1 · Preparando
8,7:1 · Pronto 8,1:1 · Atrasado 9,1:1.
Todos os pares de texto ≥ AA (4,5:1), travados em
`tests/isolation/rebrand-fase1.test.ts`. Zero texto branco ou
cinza-claro sobre fundo claro.

## Tema claro/escuro

Alternância no cabeçalho do celular e na sidebar; preferência salva
no aparelho (`localStorage`, chave `katagrowth-theme`), aplicada
antes da pintura pelo script do root layout (sem piscar) e mantida
ao navegar. Primeira vez: preferência do sistema. A escolha do
usuário manda inclusive na Cozinha/KDS.
