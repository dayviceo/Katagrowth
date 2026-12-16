# Sprint UX/UI Mobile — Operação primeiro (2026-12-16)

Pedido do Dayvidson em 2026-12-16 17:29 -03 com 7 screenshots do
celular (garçom): aplicar a skill UX/UI Evolution Engine, identificar
erros e corrigir responsividade/design tela por tela. Versão 0.21.0,
local, sem push/deploy/migration — aguardando aprovação dele.
Minimalista legível preservado; nada de voltar às cores por página.

## Auditoria (antes) — evidência dos screenshots

| # | Erro | Prioridade |
|---|---|---|
| 1 | Overflow horizontal: botão "Disponível" e cartão de som estouram a direita; barra de rolagem lateral; selo "3" cortado na borda | P1 |
| 2 | Cabeçalho gigante e duplicado: marca + nome + e-mail truncado + Avisos + Sair + chips no topo E barra inferior igual — metade da tela é navegação | P1 |
| 3 | Cartão-herói enorme (título + parágrafo) antes da função em Garçom/Pedidos/Avisos | P1 |
| 4 | Disponibilidade duplicada na tela Garçom + som em cartão grande | P2 |
| 5 | Pedidos: som + explicação longa + 3 fileiras de filtros antes da lista | P2 |
| 6 | Avisos sem acentos e aviso vencido ("aceite em até 60 segundos" horas depois) parecendo urgente; "3 não lido(s)" | P2 |
| 7 | Convite de instalação cobrindo o conteúdo ao abrir | P2 |

Nota relida pelo celular: responsividade e navegação eram o gargalo,
não a estética — o minimalista estava certo, a hierarquia mobile não.

## Correções

### Raiz (globals, layout, navegação, cabeçalho de página, instalação)
- `overflow-x: clip` em html/body e raiz (não cria container de
  rolagem; header sticky segue funcionando) + `min-w-0`/`break-words`
  em cartões, chips, badges, inputs, títulos e `main`; mídia e
  tabelas contidas. Selo da barra inferior dentro da borda, safe-area.
- Cabeçalho mobile de uma linha: nome do restaurante + Avisos + Sair
  compactos (alvos ≥44px). Marca e e-mail fora do mobile (e-mail
  segue na sidebar desktop e acessível por title/aria-label).
- Chips do topo removidos. Barra inferior manda: funções enxutas
  (garçom: Pedidos/Garçom/Avisos) direto, sem duplicação; dono vê
  Dashboard/Pedidos/Cozinha + **Mais** (folha com todas as telas da
  função, ativo marcado, fecha no X/fundo/Escape) + Avisos.
- IdentityHeader sem cartão-herói no mobile: título 21px, ícone
  menor, subtítulo curto com clamp de 3 linhas; desktop mantém
  cartão. Cozinha TV mantém leitura de longe (30–36px, escuro).
- InstallPrompt vira faixa compacta acima da barra inferior, só
  aparece após 3,5s, dispensável — não cobre a função ao abrir.
- Ritmo mobile: padding menor, `kg-card` p-4, títulos menores.

### Operação (Garçom, Entregas, Cozinha, Pedidos, Avisos)
- Garçom/Entregador: disponibilidade unificada num controle só
  (Disponível/Ocupado, alvo grande, largura total sem estourar),
  som discreto numa linha, fila logo abaixo do título curto.
- Pedidos: som numa linha sem cartão dentro de cartão; busca enxuta;
  Abertos/Fechados claros + status/tipo em chips com rolagem
  contida; explicação curta; lista sem rolar tanto. Abertos
  primeiro, busca e telefone só no detalhe preservados.
- Cozinha: TV legível mantida; no celular colunas empilhadas sem
  overflow, títulos legíveis.
- Avisos: acentos corrigidos ("estão", "configuração", "até",
  "à mesa", inclusive textos antigos via correção de exibição),
  "3 não lidos" natural, aviso de atribuição vencido rebaixado com
  selo **Expirado**, sem vermelho urgente; recente mantém urgência.

### Demais telas (varredura)
Dashboard, Equipe, Financeiro, Catálogo, Adicionais, Identidade,
QR, Domínios, Configurações, Assinatura, Suporte, Estatísticas,
login/convite/cliente, cardápio (4 templates), checkout e
acompanhamento: subtítulos curtos, função na primeira tela, grades
e tabelas contidas no celular, banners/fotos compactos no mobile
(Premium h-40, Natural h-36; desktop mantém), barra de conta do
cliente enxuta ("Convidado · conta opcional"), alvos ≥44px, sem
texto truncado feio, acentos corrigidos onde faltavam. Só classes
e textos — nenhuma lógica, dado ou permissão mudou.

## Testes
- typecheck limpo; build limpo.
- `test:isolation`: **414 passaram, 3 pulados** — 13 novos em
  `ux-mobile-operacao.test.ts` (overflow raiz, navegação sem
  duplicação, cabeçalho compacto, acentos, aviso vencido, operação
  primeiro); expectativas antigas atualizadas onde a mudança foi
  intencional (chips→folha Mais, tamanhos mobile da cozinha e dos
  templates, textos encurtados).
- Adaptador Cloudflare em cópia `scratch-uxmobile`: exit 0, cópia
  apagada.
- Smoke local: `/`, `/manager/login`, cardápio 200; Pedidos sem
  sessão 307.

## Critérios de pronto (teste dele no celular)
1. Nenhuma tela rola para o lado; selo de avisos inteiro na borda.
2. Garçom abre e já vê disponibilidade e fila, sem rolar; navegação
   só na barra inferior.
3. Pedidos abre nos abertos com a lista visível sem rolar tanto.
4. Avisos antigos sem urgência falsa; textos acentuados.
5. Dono alcança todas as telas pelo "Mais"; alerta global continua
   furando qualquer aba com som.
6. Cardápio/checkout no celular sem overflow e sem barra cobrindo
   o botão de enviar.

Visual aprovado só depois do teste no aparelho dele.
