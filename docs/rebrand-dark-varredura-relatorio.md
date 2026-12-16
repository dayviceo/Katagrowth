# Varredura modo escuro — relatório (2026-12-16, v0.23.1)

Pedido do Dayvidson após testar a fase 1 do rebrand no celular, tema
escuro, com 8 screenshots: "Antes da fase 2, passei por algumas telas
no modo escuro e as cores não estão boas, contrastantes e
responsivas." Construído localmente, sem push/deploy/migration —
aguardando aprovação e reteste no aparelho.

## Diagnóstico (causa raiz)

A Cozinha nova estava boa. O problema eram as telas ainda não
migradas: elas usavam classes de cor fixa do tema claro antigo
(`text-ink-700/800/900/950`, `bg-white`, `bg-cream-*`, fundos
amber/red claros, `border-ink-200/300`) sobre o fundo escuro novo dos
tokens — texto escuro sobre fundo escuro, ilegível, e pills/contadores
brancos puros brilhando. Confirmado nos screenshots: corpo dos
Avisos, "Sem escala definida" e texto do push; explicações de
Domínios e QR Codes; nomes Lanches/Bebidas, "Ordem 0", nome/descrição/
preço do produto e rótulo Ativo no Cardápio; nome e escala na Equipe;
rótulo "Som de pedido novo", título do estado vazio, explicação da
busca e rodapé em Pedidos.

## Correção

Migração completa para os tokens semânticos `--kg-*` de
`docs/design-system-katagrowth.md`: **~900 ocorrências em 48
arquivos**.

- `text-ink-800/900/950` → `--kg-text`; `text-ink-600/700` →
  `--kg-muted`; `text-ink-400/500` (apoio/placeholder/rótulo de
  checkbox) → `--kg-faint`.
- `bg-white` → `--kg-surface` (fim das pills brilhando: "Tudo lido",
  "Mesas: 2 de 20", "Plano: Food Grow", chips de filtro);
  `bg-cream-*`/`bg-ink-50/100/200` → `--kg-surface-2`;
  bordas/divisores → `--kg-border`/`--kg-border-strong`.
- Status: fundos/textos amber e red claros → tokens
  `--kg-status-new-*`/`--kg-status-late-*`; pedido aceito ganhou
  token novo `--kg-status-info-*` (claro #e0eefb/#0b4a7a, escuro
  #12283d/#a8d4f5); pronto (violeta) → `--kg-status-ready-*`.
- Links/acentos `text-brand-600..900` → `--kg-on-primary-soft`;
  checkbox `accent-brand-600` → `--kg-primary`.
- Base global: tabelas (cabeçalho/células/hover) e seleção de texto
  tokenizadas.

### Telas varridas

Manager: Dashboard, Pedidos, Cozinha (já boa, preservada), Garçom,
Entregas, Equipe, Financeiro, Cardápio/Catálogo (+ editar produto),
Adicionais, Identidade, QR, Domínios, Configurações, Assinatura,
Suporte, Estatísticas, Avisos, layout/sidebar/barra inferior/menu
Mais, alerta global, cancelamento, skeletons. Master: painel, leads,
restaurantes, assinaturas, templates, login. Entrada: login do
Manager, cadastro de funcionário, convite, cliente login/cadastro,
esqueci/redefinir senha, suspenso, home, tela de erro. Componentes:
botões/badges, Google, upload de imagem, placeholder de produto,
push, prompt de instalação, telas de operação da equipe.

### Exceções intencionais (documentadas, legíveis nos dois temas)

- Blocos escuros com texto claro (sidebar, herói do login, selos
  `bg-ink-900/950` + `text-white`/`text-ink-100`, overlay de modal).
- Botões saturados com texto branco (`bg-brand-600/700`,
  `bg-red-600/700/800`, `bg-amber-700`): contraste ≥ 4,5:1 nos dois
  temas porque o fundo não muda com o tema.
- Cartão de QR branco com borda tracejada: é para imprimir; o texto
  interno (QrCard) acompanha o cartão branco.
- Cardápio público do cliente, carrinho/checkout/acompanhamento e
  prévia de template: seguem a marca do restaurante com contraste
  calculado próprio, fora do tema do painel.

## Contraste medido (WCAG AA, travado em teste)

Claro: texto/fundo 15,0:1 · texto/card 16,5:1 · apoio/card 8,1:1 ·
apoio/surface-2 7,0:1 · faint/card 6,3:1 · faint/surface-2 5,5:1 ·
link/card 6,5:1 · info 7,8:1.
Escuro: texto/fundo 16,7:1 · texto/card 14,9:1 · apoio/card 10,1:1 ·
apoio/surface-2 9,0:1 · faint/card 7,9:1 · faint/surface-2 7,0:1 ·
link/card 10,1:1 · info 9,6:1.
Todos os pares de texto ≥ 4,5:1 nos dois temas, sobre fundo, card e
surface-2. Responsivo sem overflow mantido (nenhuma mudança de
layout); função/permissão/alerta/polling intactos — só classes de cor.

## Testes

- typecheck limpo; build limpo.
- `test:isolation`: **449 passaram, 3 pulados** — 3 novos
  (`rebrand-dark-varredura.test.ts`: nenhuma classe fixa ilegível no
  escopo, `bg-white` só no QR de impressão, contraste AA dos pares
  principais claro/escuro).
- Adaptador Cloudflare em cópia `scratch-dark`: exit 0, cópia apagada.
- Smoke local: `/`, `/manager/login`, `/menu/cantina-teste` 200.

## Gate

Reteste do Dayvidson no celular, tema escuro, nas mesmas telas dos
screenshots (Avisos, Domínios, QR, Cardápio, Equipe, Pedidos) e uma
passada no tema claro para confirmar que nada regrediu. Fase 2 do
rebrand só depois dessa aprovação.
