# Sprint 2 — Confiança P1 (2026-12-16)

Aprovado pelo Dayvidson em 2026-12-16 09:07 -03, a partir da análise do
vídeo de teste (`docs/analise-video-teste-2026-12-16.md`, itens P1).
Versão **0.19.0**, construído localmente, **sem push, sem deploy, sem
migration** — aguardando aprovação dele para subir. Sprint 1
(estabilidade), alerta global, operação e minimalista preservados.

## 1. Fuso horário America/Sao_Paulo em tudo

- `src/lib/format.ts` é a fonte única: exporta
  `APP_TIME_ZONE = "America/Sao_Paulo"`; `formatDateTime`/`formatDate`
  com `timeZone` explícito; novos `formatTime`, `dateKeyInAppTimeZone`,
  `weekdayInAppTimeZone`, `minutesInAppTimeZone`. Nulo/inválido vira
  "—", nunca quebra a tela.
- **Data pura `YYYY-MM-DD`** (lançamento financeiro, dia do gráfico) é
  exibida como calendário, sem deslocar o dia — só adicionar o fuso
  faria 16/12 virar 15/12.
- Auditoria completa de `toLocale*`/`Intl.DateTimeFormat`/`getHours`
  etc. em `src/`: formatação de data só existe em `format.ts`.
- Corrigido também onde o fuso afetava comportamento, não só exibição:
  escala/turno da equipe, "Hoje:" do horário no cardápio, dedupe do
  aviso de escala e janela de lançamentos do financeiro — tudo pelo
  dia de São Paulo (antes o servidor Edge em UTC adiantava 3h).
- Pedidos, cozinha, garçom/entregas, financeiro, avisos, histórico e
  master já passavam pelos formatadores: corrigidos na fonte.
  Acompanhamento do cliente não exibe data/hora; tempos relativos são
  diferenças de instante, sem fuso.

## 2. Menu marca a tela atual

- Causa do "Cozinha verde em tudo": o layout (Server Component) lia o
  caminho uma vez e não re-renderizava em navegação de cliente.
- Novo `ManagerNav` (cliente, `usePathname`) nas três superfícies —
  sidebar, chips e barra inferior — com `aria-current="page"`, ativo
  reforçado e chips rolando a tela atual ao centro.
- Lógica pura testável: `/manager` só exato (Dashboard não acende
  junto), sub-rotas marcam a dona (`/manager/catalog/products/x` →
  Cardápio), sem falso positivo por prefixo.
- Permissão por função continua no servidor; só itens visíveis descem
  para o cliente. Badge de pedidos, e-mail da conta e alerta global
  preservados.

## 3. Cozinha legível + cache que não prende CSS velho

- Diagnóstico da divergência vídeo × CSS: a paleta já era de alto
  contraste; o problema era fonte pequena (descrição 16px, colunas
  24px) + aba de operação com cache/sessão velhos + fade do `main`
  desbotando o primeiro quadro. Os três foram corrigidos.
- Título 30–36px, descrição 18px branca, colunas
  Novos/Preparando/Prontos 30px, itens 24px, adicionais/observação
  20px, botão de ação maior. Sem fade nas telas de operação.
- Contrastes medidos (WCAG, dos hex reais, travados em teste):
  título/descrição 18,52:1 · itens 16,53:1 · secundário 13,45:1 ·
  observação 11,46:1 · próximo passo 11,09:1 · mesa/contagem
  18,52:1 · menu ativo 6,47:1 · espera crítica 4,83:1.
- Service worker `katagrowth-v3`: purga cache estático antigo,
  `updateViaCache: "none"`, checagem de atualização ao abrir/voltar à
  aba; se um SW novo assume numa tela de operação sem formulário em
  digitação, recarrega uma vez (trava anti-loop) — a aba da TV pega o
  visual novo sozinha. **Nunca cacheia** `/api/`, `/manager`,
  `/master`, `/menu`, `/pedido`, `/auth`, `/convite`, `/cliente`;
  navegação é network-first sem gravar; só asset imutável entra em
  cache.

## 4. Carregamento visível

- Esqueleto discreto (`role="status"`, variante escura para a
  cozinha, sem flash claro) nas **16 áreas** do painel.
- Indicador imediato de navegação: spinner no item tocado + barra
  fina no topo, limpa na troca de rota, teto de 10s.
- Botão de envio em formulário ganha spinner, `aria-busy` e
  `disabled` anti clique-duplo (vale para cozinha, pedidos,
  garçom/entregas e demais telas que já usam o componente).

## 5. Checkout valida no campo

- Erro junto do campo para mesa não escolhida, nome, telefone, CEP e
  endereço: aparece ao sair do campo e ao tentar enviar, com
  `aria-invalid`/`aria-describedby`. Mensagem distingue faltando de
  inválido.
- Erros derivados ao vivo: corrigir apaga na hora; trocar
  delivery/retirada/mesa reajusta exigências sem perder
  carrinho/dados; ViaCEP preenchendo limpa o erro de endereço.
- Foco/rolagem até o primeiro problema, na ordem da tela.
- Botão honesto, nunca morto: continua clicável para revelar erros e
  comunica ao vivo "Para enviar, falta: …". Abaixo do mínimo, diz
  quanto falta. Só desabilita enviando ou com restaurante fechado.
- Decisão registrada: CEP vazio é válido (endereço manual) e CEP
  incompleto avisa junto do campo mas **não bloqueia** o envio com
  endereço completo — CEP é conveniência, nunca trava o pedido.
- ViaCEP, rascunho, perfil salvo, idempotência e preços do servidor
  preservados.

## 6. Pequenos P1

- Seletor de garçom: "available" virou Disponível/Ocupado/Offline.
- Texto explicativo do alerta global saiu do rodapé miúdo para cartão
  branco legível (base, semibold), sem empurrar as ações;
  prioridade/som/vibração intactos.

## Testes

- `typecheck` limpo; `build` limpo.
- `test:isolation`: **347 passaram, 3 pulados** (27 arquivos) — 49
  novos: fuso/pt-BR/alerta 11, menu/contraste/SW/loading 26,
  validação de checkout 12. Dois testes antigos que assumiam fuso
  local foram ajustados para instantes UTC equivalentes em SP.
- Adaptador Cloudflare em cópia `scratch-confianca`: **exit 0**,
  cópia apagada.
- Smoke local: `/`, login, esqueci-senha, `sw.js` e manifest 200;
  `/manager/orders` sem sessão 307 para login.

## Critérios de pronto — teste do Dayvidson (após deploy aprovado)

1. Pedido novo aparece com o horário de Blumenau, igual ao relógio do
   aparelho (não +3h).
2. Navegar por Dashboard → Pedidos → Cozinha → Financeiro: o menu
   marca a tela certa em cada troca, sem recarregar a página.
3. Cozinha legível de longe (TV ou afastando o celular): descrição e
   Novos/Preparando/Prontos nítidos, sem piscar a cada atualização.
4. Trocar de tela mostra carregamento imediato; botão de ação mostra
   estado pendente e não aceita clique duplo.
5. Checkout: tentar enviar sem mesa/nome/telefone/endereço mostra o
   erro junto do campo e leva até ele; corrigir apaga o erro; o botão
   diz o que falta.
6. Alerta global continua furando qualquer aba, com o texto
   explicativo legível.

Não declarar aprovado antes desse teste no aparelho dele.
