# Retrabalho UX/UI completo — relatório de abertura

Pedido do Dayvidson em 2026-12-16 04:59 -03, com 4 referências
(app claro apetitoso, dashboard escuro, app delivery escuro/laranja,
dashboard claro com métricas). Construído local, versão 0.14.0.
Sem push, sem deploy, sem migration — aguardando aprovação dele.
Referências adaptadas, nunca copiadas: nenhuma marca, layout ou
imagem de terceiro foi reproduzida.

## Direção de design e porquê

- **Cliente claro e apetitoso** (ref. 1): fundo creme quente, cards
  brancos arredondados com sombra suave, foto real em destaque,
  preço grande na cor do restaurante, botão "Pedir" em pílula com
  "+" circular, categorias em chips com miniatura da foto do
  primeiro produto da categoria, busca em pílula com ícone.
  A cor do restaurante continua mandando (`--menu-primary`); o
  verde KataGrowth não briga com a identidade de quem vende.
- **Manager/Master dashboard moderno** (refs. 2 e 4): sidebar
  escura verde-tinta no desktop com ícones e item ativo em verde,
  barra inferior no celular com as ações principais ao alcance do
  polegar + chips roláveis com a navegação completa, fundo creme,
  cards de métrica com barra de progresso até o limite do plano.
  Escolha documentada: operação em tema claro sobre creme (legível
  no sol da rua e no salão) com navegação escura elegante; cozinha
  mantém cards grandes legíveis à distância.
- **Sistema de design em um lugar só**: tokens em
  `tailwind.config.ts` (brand verde, ink verde-tinta, cream,
  accent âmbar, sombras soft/pop/glow, animações fade-up e
  alert-pulse) e componentes em `globals.css`
  (kg-card/kg-input/kg-label/kg-title/kg-badge/kg-chip/kg-empty/
  alertas) + Button (primary/secondary/danger/ghost), Card,
  PageHeader, EmptyState, Badge, Input, Select.
- **Acessibilidade**: alvo de toque ≥ 44px, foco visível com anel,
  contraste conferido nos pares principais, campo com fonte ≥ 16px
  (sem zoom automático no iOS), `prefers-reduced-motion`
  respeitado, safe-area na barra inferior e na barra de contatos.
- **pt-BR com acentos** nas telas retrabalhadas (navegação, selos,
  busca, rodapé do cardápio, página inicial, convite).

## Antes / depois por área

- **Página inicial**: de texto solto para hero escuro com proposta,
  dois caminhos (painel/demonstração) e três cards do que o sistema
  faz — sem número ou depoimento fictício.
- **Login/cadastro/convite/cliente/recuperar senha**: casca única
  com marca KataGrowth, card arredondado, botão Google em pílula,
  campos grandes com foco verde.
- **Cardápio (4 templates)**: Minimal, Premium, Fast Food e Natural
  continuam distintos (layout, hierarquia, foto), todos com cards
  arredondados, sombra, preço em destaque, chips de categoria com
  miniatura, selo Destaque âmbar, Indisponível esmaecido sem ação,
  barra de mesa fixa e barra "Ver pedido" maior e flutuante.
  Sem foto continua "Sem foto" neutro e compacto — nunca imagem
  gerada fingindo ser do restaurante.
- **Carrinho/checkout**: folha inferior arredondada sobre fundo
  desfocado, botões grandes; fluxo, rascunho e preços do servidor
  intactos.
- **Acompanhamento/avaliação**: título grande, linha do tempo com
  círculos e anel de progresso, conclusão com selo verde em
  degradê, resumo em card.
- **Dashboard**: métricas com rótulo, número grande e progresso até
  o limite; card Pedidos destacado em verde quando há pedido novo.
- **Pedidos**: selo de status com cor consistente (recebido verde,
  aceito azul, preparando âmbar, pronto violeta, concluído cinza,
  cancelado vermelho), filtros em chips, próximo passo visível.
- **Cozinha**: colunas e cards grandes mantidos, tipo (mesa/
  delivery/retirada) em selo colorido, botão de ação grande.
- **Garçom/Entregas**: fila e disponibilidade com o mesmo sistema;
  alerta de atribuição em tela cheia com degradê vermelho e botão
  de aceitar grande em pílula.
- **Alerta global**: degradê vermelho, pulso no título, ações em
  pílula (aceitar em verde), badge de pendências agora em todos os
  lugares de navegação (sidebar, chips e barra inferior).
- **Equipe, Financeiro, Cardápio (gestão), Adicionais, Identidade,
  QR Codes, Domínios, Configurações, Assinatura, Suporte,
  Estatísticas, Avisos, Master**: mesma casca, títulos, cards,
  campos, tabelas com cabeçalho e linhas respiráveis, estados
  vazios e alertas padronizados. Financeiro com gráfico em verde
  da marca e meta com barra de progresso.
- **Carregamento**: esqueletos com a cara do sistema no painel e
  no cardápio público (`loading.tsx`).

## O que foi preservado (sem exceção)

Permissões por função validadas no servidor, alerta global com
som/vibração/badge/dispensa que volta, fluxo de pedido
mesa/delivery/retirada com preço do banco, convite por link,
login Google, e-mail automático, operação completa por função,
cancelamento dos dois lados, avaliação, financeiro só de
concluídos. Nenhuma regra de negócio foi reescrita; nenhuma
migration nova.

## Limites honestos

- Não testado ao vivo no aparelho dele: contraste no sol, tamanho
  da barra inferior com o teclado aberto e a sidebar em notebook
  pequeno precisam do olho dele.
- Fotos continuam dependendo do restaurante enviar foto real;
  template sem foto não inventa imagem.
- Acentos corrigidos nas telas retrabalhadas; textos internos
  antigos de ajuda ainda têm trechos sem acento (não afetam uso).

## Roteiro de teste visual

Celular: página inicial → demonstração do cardápio (chips com
miniatura, Pedir, carrinho, checkout) → acompanhamento; login
Google → Garçom (barra inferior, fila) → pedido de mesa com o
garçom em outra aba (alerta furando a tela). PC: dono no
Dashboard (sidebar, métricas), Financeiro, Equipe, Cozinha em
tela cheia, Master. Conferir: nada quebrado, texto legível,
botões grandes, pedido continua chegando com prioridade.

## Testes

- typecheck limpo; build limpo.
- test:isolation: 213 passaram, 3 pulados (live). 9 expectativas
  visuais/estáticas atualizadas e justificadas (badge
  data-orders-badge, acentos, marcadores de template).
- Adaptador Cloudflare em cópia scratch-ux: exit 0, cópia apagada.
- Smoke local: /, login, signup, cliente, convite inválido,
  cardápio e recuperar senha 200; Manager/Pedidos/Cozinha/
  Garçom/Master 307 sem sessão.
