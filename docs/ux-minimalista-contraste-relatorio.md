# Simplificação minimalista + contraste e legibilidade — KataGrowth v0.16.0

Data: 2026-12-16. Método: UX/UI Evolution Engine (auditoria → classificação
→ implementação autorizada → testes). Local, sem push/deploy/migration,
aguardando aprovação visual do Dayvidson.

Feedback que originou (2026-12-16 07:27 -03, após ver a v0.15.0 no ar):
"Deixe tudo com uma estética mais simples e minimalista, e responsiva,
tem cores sem contraste, textos que não dá pra ler, entre outras coisas
visuais." O redesign página por página exagerou: 18 cores de identidade,
padrões decorativos, degradês e textos fracos. Esta sprint corrige, sem
defender o design anterior.

## Auditoria de contraste (antes) — pares medidos, WCAG AA = 4.5:1 texto normal

| Par (antes) | Ratio | Veredito |
|---|---|---|
| ink-400 #7d988a sobre branco | 3.12:1 | reprovado (texto secundário) |
| ink-300 #a7bcb0 placeholder sobre branco | 2.01:1 | reprovado |
| ink-500 #5f7c6d sobre cream-100 (estado vazio) | 4.24:1 | reprovado |
| ink-500 sobre branco | 4.57:1 | no limite, texto pequeno frágil |
| eyebrow âmbar #d97706 sobre branco | 3.19:1 | reprovado |
| branco sobre âmbar-500 #f59e0b (ícone cozinha/disponibilidade) | 2.15:1 | reprovado |
| branco sobre laranja #ea580c | 3.56:1 | reprovado |
| branco sobre ciano #0891b2 | 3.68:1 | reprovado |
| branco sobre céu #0284c7 | 4.10:1 | reprovado |
| branco sobre brand-500 #22a35f (topo do degradê do botão) | 3.24:1 | reprovado |
| branco translúcido (white/20–80) sobre vermelho/escuro | variável | reprovado em vários pontos |
| opacity-60 em card indisponível/concluído | ~metade do contraste | texto apagado |

Classificação (skill): P1 — legibilidade/contraste em telas de operação e
cliente; P2 — excesso de cor/degradê/sombra (carga cognitiva, princípios
7 e 8); P3 — textos de 10–11px e alvos < 44px residuais. Sem P0 (nenhuma
função quebrada).

## Correções (depois) — pares medidos

| Par (depois) | Ratio |
|---|---|
| ink-900 #17211c sobre fundo #f7f7f5 (texto principal) | 15.41:1 |
| ink-600 #43544b sobre branco (texto de apoio) | 8.05:1 |
| ink-500 #52645a sobre branco (secundário mínimo) | 6.31:1 |
| ink-500 sobre fundo #f7f7f5 | 5.88:1 |
| branco sobre brand-600 #146c3e (botão principal sólido) | 6.47:1 |
| brand-700 #0f5a33 sobre branco (links/eyebrow) | 8.30:1 |
| branco sobre red-700 (perigo/cancelar) | 6.47:1 |
| âmbar-800 sobre âmbar-50 (avisos) | 6.84:1 |
| branco sobre ink-900 (blocos escuros, avatar, cozinha) | 16.53:1 |
| ink-100 sobre ink-950 (sidebar/cozinha) | >12:1 |

Cor do restaurante no cardápio: novo cálculo em
`src/modules/menu/helpers.ts` (`menuColorVars`) — `--menu-primary-strong`
escurece a cor até ≥4.7:1 sobre branco e é usada em todo texto sobre
claro e todo fundo de botão com texto branco; `--menu-primary-on-dark`
clareia até ≥4.7:1 sobre ink-950 (Premium). Cor clara (ex.: amarelo)
nunca recebe texto branco nem vira texto ilegível. Nenhum texto sobre
foto/banner: no Premium o nome saiu de cima do banner para área sólida;
selos sobre foto têm fundo sólido.

## O que foi removido/simplificado

- Arco-íris de identidades: as 18 cores/padrões kg-id-* viraram um
  cabeçalho neutro único (ícone ink-900, eyebrow brand-700). Diferenciação
  entre páginas = título, conteúdo e layout. Cozinha mantém escuro de
  alto contraste (TV) e garçom/entregador mantêm alvos grandes — função,
  não enfeite.
- Degradês: zero `bg-gradient`/radial/linear no código de telas.
- Fundos pastel decorativos (violeta/rosa/céu/laranja/ciano/índigo…)
  viraram branco/cream-100 com borda ink-200. Cor restou onde comunica:
  status de pedido, disponibilidade, ação principal, erro/sucesso/alerta,
  receita/despesa, seleção.
- Sombras: shadow-pop/glow eliminados; shadow-soft virou sombra mínima.
- Texto: zero 10–11px; text-xs só em rótulo/selo/eixo; informação
  importante (preço, total, mesa, endereço, cliente, status) em
  text-base+ semibold; preços grandes ink-950. Placeholder ink-500
  (6.31:1). Fim de opacity que apagava card (indisponível = foto cinza +
  selo sólido, nome/preço legíveis).
- Botões: principal sólido brand-600, perigo red-700, secundário branco
  com borda ink-300; alvos ≥44px (operação ≥52–72px nos alertas).
- Responsivo: sem overflow horizontal previsto em ~360px (min-w-0,
  break-words/break-all, grids de dinheiro em 1 coluna <480px, gráfico
  com valores espaçados no celular, folhas de carrinho/checkout com
  altura máxima e rolagem interna, barra inferior com padding no main,
  pb-44 no cardápio para a barra do carrinho não cobrir o fim da lista).
  Não há tabelas largas nas telas do Manager/Master.

## Pontuações da skill (0–10)

Antes (v0.15.0, na leitura do dono): identidade 6, hierarquia 6,
usabilidade 7, navegação 8, responsividade 7, acessibilidade 5,
performance 8, consistência 6, qualidade funcional 9, design system 7 —
média 6.9. (A estimativa anterior de 8.4 estava errada; o teste dele
reprovou contraste e legibilidade.)

Depois (estimada por medição de contraste + varredura de código, a
confirmar no aparelho dele): identidade 7, hierarquia 8, usabilidade 8,
navegação 8, responsividade 8, acessibilidade 9, performance 8,
consistência 9, qualidade funcional 9, design system 8 — média 8.2.
Não afirmamos teste visual: quem aprova é o Dayvidson no celular/PC.

## Testes

- typecheck limpo; build limpo.
- test:isolation: 213 passaram, 3 pulados (live). Expectativas visuais
  atualizadas e justificadas: indisponível `opacity-60` → `grayscale` +
  selo; Premium h-72/bg-[#121110]/anel dourado/texto creme → h-56/
  bg-ink-950/anel branco/texto branco; Fast Food cor original → cor
  forte com contraste; Natural cantos/fundo → simples; acento em
  "Pedido concluído".
- Adaptador Cloudflare em cópia scratch-minimal: exit 0, cópia apagada.
- Smoke local: /, logins, cadastro, cliente, convite inválido, recuperar
  senha e cardápio 200; Pedidos/Cozinha 307 sem sessão.
- Varredura final: zero degradê, zero texto 10–11px, zero shadow-pop/
  glow, zero ink-300/400 como texto sobre claro (restam estrela vazia
  decorativa com aria-label e placeholder sobre fundo escuro, ambos ok).

## Roteiro de teste visual (Dayvidson)

1. Celular, cardápio: preço e nome legíveis de relance? Botão Pedir
   legível? Produto indisponível dá pra ler? Rola até o fim sem a barra
   do carrinho cobrir nada?
2. Celular, garçom: mesa gigante, botões grandes, disponibilidade legível.
3. PC, dono: Dashboard/Pedidos/Financeiro limpos, sem cor sobrando,
   textos de apoio legíveis sem apertar os olhos.
4. Cozinha no PC/TV: escuro, grande, legível de longe.
5. Login/convite no celular: campos e botão legíveis, teclado não cobre
   o botão principal.
6. Se algo ainda estiver ilegível ou feio, mandar print da tela exata.
