# Referências visuais — Etapa 1: cardápio estilo iFood + QR geral embaixo (2026-12-17)

Primeira das 4 etapas aprovadas pelo Dayvidson (gate de aprovação entre
cada uma). Versão 0.28.0, construída **localmente, sem push, sem
deploy e sem migration** — aguardando aprovação dele antes de subir.
Nenhum dado/produto/mesa apagado; carrinho persistente, cálculo de
valores (servidor recalcula) e envio de pedidos intactos.

## Implementado

### Menu público (/menu/[slug], 4 templates)
- **Cabeçalho profissional estilo iFood** nos 4 templates
  (Minimal/Premium/Fast Food/Natural, gate de plano intacto): banner,
  logo do restaurante sobrepondo o banner, nome, endereço (quando
  cadastrado) e **selos de informação só com dado real**:
  - **Aberto agora / Fechado** derivado do horário cadastrado
    (`opening_hours`) no fuso America/Sao_Paulo, com "fecha às HH:MM"
    / "abre às HH:MM"; fechamento depois da meia-noite (18:00–02:00)
    conta aberto na virada, inclusive pela entrada de ontem. Sem
    horário de hoje cadastrado → **nenhum selo** (nunca inventa).
  - **Hoje HH:MM – HH:MM**, **~N min** (tempo estimado cadastrado),
    **Entrega R$ X** (taxa > 0) e **Mínimo R$ X** (pedido mínimo > 0).
    Taxa 0 não vira "grátis" (0 também é "não configurado").
- **Barra fixa mantida e melhorada**: busca + chips de categoria
  sticky abaixo da faixa de mesa, Lista/Grade, sombra ao grudar,
  **botão limpar busca (✕)** e **contador de resultados**
  ("N itens encontrados") durante a busca.
- **Cards modernos**: foto em destaque como antes; produto sem foto
  ganha **placeholder elegante** (monograma com a inicial sobre fundo
  tingido da cor do restaurante), sem o texto cru "Sem foto" no card.
  Título, descrição resumida, preço destacado, selos Destaque/
  Indisponível mantidos.
- **Card inteiro tocável** abre o modal do produto (padrão iFood),
  só para item disponível com pedidos abertos; botão Pedir continua
  sendo o caminho de teclado/leitor de tela e não dispara clique
  duplo. Indisponível/pedidos pausados = card sem ação, como antes.
- **Modal do produto**: sem foto, faixa elegante com monograma na cor
  do restaurante; cada grupo de adicionais mostra instrução
  ("Escolha 1 opção" / "Escolha até N · X/N escolhidas") além do selo
  obrigatório/opcional. Lógica de adicionais, quantidade, observação
  e preço **sem mudança** (servidor continua recalculando).
- Mantidos: indicador de mesa fixo (sticky) vindo do QR, carrinho
  persistente, dados do cliente salvos, voltar sem perder dados,
  faixa "Acompanhar pedido", temas e contraste AA da cor do
  restaurante, mobile-first sem rolagem infinita desorganizada.

### Manager → QR Codes e mesas (/manager/qr)
- **QR geral do cardápio movido para a parte inferior da página**,
  abaixo de "Mesas do salão": topo/centro focados na operação e na
  seleção das mesas. Baixar SVG, Copiar link, Abrir e **Registrar QR
  do menu** funcionando como antes; aviso de plano sem mesas agora
  aponta para o QR "abaixo"; subtítulo atualizado.

## Pendente (próximas etapas, com gate)
- Etapa 2: cadastro visual (foto de mesa/área, passo a passo de
  montagem no produto) — deve precisar de migration, apresentada
  antes de aplicar.
- Etapa 3: Cozinha/KDS com foto + ficha de montagem.
- Etapa 4: Garçom com foto dos itens + foto da mesa/área e miniaturas
  nas demais telas. Pergunta aberta dele: foto da mesa direto no card
  ou em botão "Ver foto do local".
- Nesta etapa: nada pendente de código. Status/tempo/taxa só aparecem
  se o restaurante cadastrar horário/tempo/taxa em Configurações
  (Cantina Teste: conferir o que está cadastrado ao testar).

## Verificação local
- `npm test`: **541 testes passando / 3 skipped** (base 531 + 10 novos
  em `tests/isolation/cardapio-ifood-etapa1.test.ts`: status
  aberto/fechado/virada/sem dado, selos condicionais, card tocável,
  modal, ordem da página de QR). Testes que travavam o texto antigo
  "Sem foto" e o cabeçalho centrado do Premium foram atualizados para
  o novo contrato.
- `npm run typecheck`: ok. `npm run build`: ok (menu 19,2 kB).

## Como ele testa (após aprovação + deploy)
1. Abrir `katagrowth.pages.dev/menu/cantina-teste` no celular:
   banner, logo sobrepondo, nome e selos (status/horário/tempo/taxa
   só se cadastrados em Configurações — cadastrar horário de hoje e
   tempo estimado para ver os selos; apagar e recarregar para ver que
   somem sem inventar).
2. Rolar: barra de busca/categorias gruda no topo; tocar num chip
   pula para a categoria; buscar "burger" mostra contador e ✕ limpa.
3. Tocar no card do X-Burger (não só no Pedir): abre o modal;
   adicionais mostram "Escolha… X/N"; adicionar e conferir carrinho,
   voltar sem perder dados, Lista/Grade.
4. Produto sem foto: monograma elegante, sem texto cru.
5. Escanear QR da Mesa 1: faixa "Mesa 1" continua fixa ao rolar e no
   checkout.
6. Manager → QR Codes e mesas: mesas primeiro (Mesa 1/2/3), QR geral
   no fim da página; Baixar SVG/Copiar link/Abrir funcionando.
7. Trocar o template em Identidade (Minimal/Premium/Fast
   Food/Natural) e repetir 1–3 em cada um; ler no sol (contraste).
