# Redesign v0.38.0 — relatório (local, não publicado)

Pedido do dono em 2026-12-17: refazer todo o design com Brand & Visual
Design Engine + UX/UI Evolution Engine — cara de empresa profissional
de software, mesma identidade celular/PC como aplicativo, animações,
sons configuráveis, configurações nos lugares certos. Sem migração.

## Direção visual

Neutro quente refinado (fundo `#f5f4ef` claro / `#0e1310` escuro),
tinta profunda, verde-marca contido (só ação primária/pronto/marca),
ativo preto/branco, cor por contexto (status, cor do restaurante no
cardápio). Profundidade por camadas: borda + sombra curta + sombra
grande em destaque. Raio consistente (14/18px), tipografia do sistema
com tracking apertado em títulos e números tabulares, ícones SVG
stroke 2 em toda a interface (sem emoji). Motion curto com easing
único (`cubic-bezier(.22,1,.36,1)`): entrada de página, rise
escalonado em seções, pop em confirmação/pedido novo, skeleton com
shimmer; `prefers-reduced-motion` desliga tudo.

## Contraste medido (WCAG)

| Par | Claro | Escuro |
|---|---|---|
| Texto/fundo | 15,01:1 | 17,06:1 |
| Apoio/fundo | 7,31:1 | 10,48:1 (sobre surface) |
| Placeholder/branco | 6,31:1 | 8,17:1 (faint/surface) |
| Branco/primário | 6,47:1 | 8,41:1 (on-primary) |
| Ativo | 16,53:1 | 16,66:1 |
| Erro/branco | 6,57:1 | — |

Suíte de contraste existente verde nos dois temas.

## Antes → depois por área

- **Home comercial:** header fixo de vidro com navegação e CTAs, hero
  em 2 colunas com ilustração da operação (canais/status reais, selo
  "Ilustração", zero número inventado), recursos/planos/passos com
  motion escalonado, plano recomendado com borda preta e sombra grande.
- **Auth/cliente/convite/master login:** cartão centrado com sombra
  grande sobre fundo do sistema, selos de contexto, divisores visíveis,
  skeleton no reset, painel preto/branco no login do manager.
- **Master:** sidebar com ícones consistentes, ativo preto/branco,
  métricas com hierarquia, listas com hover, diálogos com pop.
- **Manager (shell):** sidebar refinada com ponto de marca, barra
  inferior de vidro com indicador verde do ativo, topo mobile de
  vidro; **SoundToggle ao lado do ThemeToggle** nos dois lugares.
- **Dashboard:** faturamento em linha cheia no celular, pares de
  métricas, stagger de entrada, vazios úteis.
- **Configurações reorganizadas:** nova seção "Aparência e sons deste
  aparelho" (tema + som explicados como preferência do aparelho),
  atalhos por âncora para cada seção.
- **Demais abas manager** (catálogo, produto, adicionais, identidade,
  domínios, QR, avisos, assinatura, suporte, estatísticas, financeiro,
  clientes/CRM, pedidos): consistência de cards/vazios/motion, sem
  animação de entrada na tela de operação de pedidos.
- **Cozinha:** faixa/anel na cor do status, timer maior com ponto do
  status, quantidade em selo preto/branco, pop só em pedido novo
  (≤2 min), tipo do pedido por contexto sem verde indevido.
- **Garçom/entregador:** cores fixas removidas (sumiam no escuro),
  disponibilidade segmentada, alvos 52–72px, navegação grande.
- **Cardápio público:** toolbar/categorias de vidro sticky, cards com
  hover lift, placeholder sem foto em gradiente da cor da loja (sem
  foto falsa), carrinho flutuante maior; cor ativa continua a do
  restaurante com contraste protegido; sem scroll infinito.
- **Checkout/tracking:** rodapés de vidro, painéis com sombra grande,
  som de sucesso após confirmação do servidor, progresso animado,
  pop a cada mudança de status, skeleton no carregamento.
- **Erros/404/loading:** cartão com marca, botões do sistema, skeleton.

## Sons (novo)

`src/lib/sound.ts`: WebAudio sintetizado (sem arquivo), toques
tap/success/ready/alert suaves; preferência por aparelho em
localStorage com mudo persistido (`SoundToggle`, amostra ao ligar).
Alerta de atribuição respeita o mudo; alerta global de pedidos mantém
o opt-in existente por restaurante. Limite: navegador só toca após
interação; som de sucesso pode ser cortado pelo redirect ao tracking.

## Validação

Typecheck limpo; **675 testes passaram / 3 skipped** (mesma base da
v0.37.0; testes de versão/âncora/cor de tema atualizados para os novos
tokens); build de produção OK. Nenhuma lógica, action, query, preço
ou número alterado. Sem migração.

## Limites honestos / julgamento do dono

- Não publicado: aprovação é no aparelho dele (celular + PC, claro e
  escuro), principalmente topo mobile do manager em 360px com dois
  toggles, hero da home, cozinha de longe e cardápio da Cantina Teste.
- Tipografia continua a do sistema (sem fonte externa = sem custo de
  carregamento); fonte de marca é decisão futura dele.
- Ilustração da home é interface ilustrativa rotulada, não foto nem
  prova social.
