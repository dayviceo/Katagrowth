# Sprint 3 — Operação que vende P2 (v0.20.0)

Aprovado pelo Dayvidson em 2026-12-16 09:26 -03, a partir da análise do
vídeo de teste (`docs/analise-video-teste-2026-12-16.md`, itens P2).
Construído localmente, **sem push, sem deploy, sem migration** —
aguardando aprovação para subir. Sprints 1 (estabilidade) e 2
(confiança), alerta global, matriz de permissão e polling leve intactos.

## 1. Dashboard do dia

A primeira tela do dono agora responde "como está meu restaurante hoje":

- **Receita de hoje** (só pedidos concluídos), **pedidos de hoje**
  (concluídos e cancelados discriminados), **ticket médio do dia**,
  **abertos agora** com contagem exata.
- Lista dos abertos com código, destino (mesa/delivery/retirada),
  status, hora no fuso America/Sao_Paulo, total e **próximo passo**
  (aceitar → preparo → pronto → levar à mesa / sair para entrega /
  entregar no balcão), linkando para a fila.
- **Mais vendidos de hoje** (só concluídos, com adicionais).
- **Pendências reais com link direto**: cardápio pausado →
  Configurações; convite pendente → Equipe (só dono/gerente, para não
  virar link morto para staff); produto sem foto → tela do produto;
  grupo de adicionais não vinculado → Adicionais. Fato desconhecido
  (consulta falhou) não vira pendência inventada.
- Estado vazio honesto: "Nenhum pedido hoje ainda" + atalhos
  QR / Cardápio / Equipe. Falha de consulta mostra aviso e "—",
  nunca zero inventado.
- Cadastro (categorias/produtos/imagens + limites do plano) virou
  resumo discreto; Assinatura virou linha discreta; o card
  **"Em breve (fases seguintes)" saiu da tela principal**.
- Garçom/cozinha/entregador continuam caindo na tela da função.
  Nenhum polling novo: leitura enxuta com cliente de sessão/RLS,
  colunas mínimas e tetos.

## 2. Financeiro sem leitura falsa

- **Margem honesta**: sem despesa lançada no período, a margem é
  nula e a tela avisa "sem despesas lançadas no período — margem não
  calculada (não é 100%…)". Nunca mais 100% enganoso. Card Despesas
  mostra o nº de lançamentos ou "nenhuma despesa lançada".
- **Meta com contexto**: "Faltam R$ X em N dias… R$ Y por dia para
  bater a meta" (dias restantes contando hoje, fuso SP) ou "Meta do
  mês batida, com R$ Z acima".
- **Gráfico visível**: barras com contraste (`bg-brand-700`, hoje em
  destaque), fundo branco com borda e linha de base, valor legível
  sobre a barra, dia rotulado ("16/12 hoje") e lista expansível
  "Valores por dia" com todos os valores.
- Período sempre rotulado com datas reais; receita só de concluídos
  + lançamentos manuais, como antes.

## 3. Prévia de templates e marca no cardápio

- Na Identidade, cada template mostra **prévia fiel e diferenciada**
  (Minimal editorial numerado, Premium escuro centralizado, Fast Food
  com cabeçalho na cor e caixa alta, Natural creme arredondado) com
  **nome, logo, banner e cor reais do restaurante** e o **produto
  real dele** (foto real aprovada ou "sem foto" compacto; sem produto,
  a tela avisa honestamente — nunca item fictício nem foto gerada).
  Template atual com selo "Atual"; gate de plano e salvamento intactos.
- Cardápio do cliente: nome/logo/banner **do restaurante** em
  destaque (sem logo, monograma com a inicial na cor dele — nunca a
  marca da plataforma); título da aba "{Restaurante} — Cardápio";
  KataGrowth só como crédito discreto no rodapé:
  **"Cardápio por KataGrowth"**.
- **"Sem foto" compacto** nos 4 templates, lista e grade: altura
  contida, ícone e texto discretos, sem dominar a tela.

## 4. Pedidos abertos primeiro

- A lista abre na aba **Abertos** (recebido/aceito/preparando/pronto,
  com contagem); **Fechados** (concluído/cancelado) em aba separada.
  Link antigo `?status=completed` abre direto nos fechados.
- **Busca** por código (com/sem `#`), nome (sem acento) e telefone
  (só dígitos); **filtro por tipo** mesa/delivery/retirada e chips de
  status dentro da aba. Busca/filtro via URL sobre o conjunto já
  carregado — **zero consulta extra**, sobrevive ao polling leve; o
  limite é dito na tela (busca nos abertos + fechados recentes, não
  no histórico inteiro).
- **Telefone fora da lista**: o card nem recebe o contato na
  estrutura; telefone (com link `tel:`), pagamento, observação,
  cancelamento e avaliação só dentro de "Detalhes do pedido".
- Ações, matriz de permissão, modal de cancelamento, reatribuição e
  alerta global intactos. Vazios distintos com ação real de limpar.

## 5. Pequenos P2

- **Equipe**: lista de funcionários antes do cadastro; formulário
  recolhível "+ Cadastrar funcionário" (aberto se a equipe estiver
  vazia). Convite/link/WhatsApp/e-mail/escala intactos.
- **Placeholder de produto sem foto** na gestão: inicial em círculo
  com tom suave determinístico pelo nome + ícone discreto — digno,
  sem cara de imagem quebrada; detalhe sem foto diz honestamente
  "ainda sem foto… envie foto real".

## Testes

- typecheck limpo; build limpo.
- `test:isolation`: **401 passaram, 3 pulados** — 54 novos
  (dashboard/financeiro 21, templates/marca 13, pedidos/equipe/
  placeholder 20), incluindo: receita/ticket só de concluídos, fuso
  (02:00 UTC = dia anterior em SP), margem nula sem despesa, meta
  por dia, abertos primeiro, busca por código/nome/telefone,
  telefone ausente da estrutura da lista, prévia com dados reais.
  Duas expectativas antigas atualizadas pela spec (dashboard sem
  "Em breve"; rodapé do cardápio).
- Adaptador Cloudflare em cópia `scratch-vende`: **exit 0**, cópia
  apagada.
- Smoke local: `/`, login e cardápio 200; `/manager/orders` sem
  sessão 307.

Não testado ao vivo: visual das prévias, dashboard com pedidos reais
do dia e leitura no celular — gate do Dayvidson. Não declarar
aprovado antes do teste no aparelho.

## Critérios de pronto (teste dele)

1. Abrir o painel: em 5 segundos dá para dizer quanto vendeu hoje,
   quantos pedidos abertos há e qual o próximo passo de cada um.
2. Financeiro sem despesa lançada não mostra margem de 100%; gráfico
   legível no celular; meta diz quanto falta por dia.
3. Identidade: os 4 templates se distinguem pela prévia com a cara
   do restaurante dele.
4. Pedidos abre nos abertos; buscar pelo código acha; telefone só
   aparece ao abrir os detalhes.
5. Cardápio do cliente parece do restaurante, não da KataGrowth.

## Roteiro de demonstração — 3 minutos

1. **(0:00) Cardápio no celular do dono** — "Esse é o cardápio do seu
   restaurante, com seu nome, sua logo e sua cor. O cliente escaneia
   o QR da mesa e pede sem baixar nada." Mostra lista/grade e busca.
2. **(0:40) Pedido de mesa ao vivo** — faz um pedido pelo QR da
   Mesa 1. O alerta fura qualquer aba do painel com som: "Pedido novo
   nunca fica escondido."
3. **(1:10) Cozinha e garçom** — cozinha marca preparando e pronto; o
   sistema chama o garçom disponível sozinho; ele aceita e leva. No
   celular do cliente, o acompanhamento avança etapa por etapa.
4. **(1:50) Dashboard do dia** — "Aqui você vê o dia: receita,
   pedidos, abertos agora e o que falta resolver no cadastro."
5. **(2:20) Financeiro honesto** — receita só de concluído, meta com
   quanto falta por dia, gráfico legível. "Sem número inventado:
   se não lançou despesa, ele diz que não calculou a margem."
6. **(2:45) Fecho** — planos Start R$49 / Grow R$99 / Pro R$199,
   demonstração primeiro, personalização após pagamento confirmado.
   Limites honestos: pagamento do cliente é registrado (Pix/dinheiro/
   cartão na entrega), link atual é o `.pages.dev`.
