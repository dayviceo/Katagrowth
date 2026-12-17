# Redesign v0.39.0 — relatório (local, não publicado)

Data: 2026-12-17. Origem: julgamento do dono no aparelho sobre a v0.38 — gráfico
decorativo, navegação informativa demais, push com app fechado em dúvida e
estética genérica/com cara de IA. Acrescentado no mesmo escopo: rebrand da logo
e da identidade inteira. **Nada publicado; logo e estética são proposta
aguardando o julgamento dele.**

## 1. Métricas que funcionam (nada decorativo)

- **Faturamento no período**: cada barra é botão acessível (`aria-pressed`,
  rótulo completo com valor e pedidos); abre no bloco de maior faturamento;
  painel de detalhe mostra valor, pedidos, % do período e leva a
  **Pedidos deste bloco** e **Financeiro deste bloco**, já filtrados.
  Anterior/Próximo para blocos estreitos (mês).
- **Filtro de período real em Pedidos** (não existia): `de`/`fim`/`bloco`
  validados no servidor, limite na consulta do banco, banner do período ativo
  com "Limpar período", filtro preservado em abas/chips/busca.
- **Cards e canal clicáveis**: Faturamento/Ticket → Financeiro do período;
  Pedidos → concluídos do período; Abertos → fila; Mesa/Delivery/Retirada e
  taxas → concluídos filtrados por tipo+período.
- **Custo e resultado**: cada linha linka ao detalhe; sem despesa, CTA
  "Lançar despesa do período"; falha de carga ganha "Tentar de novo".
- **Mais vendidos**: detalhe expansível com média/unidade e % do faturamento.
- **Estatísticas**: cards com destino real, cancelamentos com % por motivo e
  link aos cancelados do período, tempos linkando concluídos, mapa de calor
  como tabela semântica legível (não esconde mais as células).
- Limite honesto: lista de pedidos por período tem teto de 200 mais recentes
  (declarado na tela); números do dashboard/estatísticas continuam exatos.

## 2. Navegação compacta

A grade de cartões "Todas as telas" virou **lista densa agrupada** (linha de
44px, ícone+nome+seta), **busca fixa no topo** (sem acento/caixa, com limpar)
e **Recentes reais** (últimas telas tocadas neste aparelho, validadas contra o
papel, máx. 4). Papéis, links, badge de pedidos e barra inferior preservados.

## 3. Push com app fechado — auditoria e correções

Já existia: Web Push real server-side (VAPID + criptografia RFC 8291), envio
por membro/papel, gatilho de pedido novo, PWA standalone. Lacunas corrigidas:

- Service worker: clique só navega para link interno `/manager...` (antes
  aceitava qualquer link do payload), foca janela existente ou abre nova;
  `pushsubscriptionchange` reassina e registra no servidor.
- Assinatura passa pela rota autenticada `POST /api/manager/push`: tenant,
  membro e papel derivados da sessão no servidor, nunca do corpo; endpoint
  único por aparelho; papel lido na hora do envio.
- Estados do aparelho honestos e guiados: sem suporte, iPhone sem PWA
  instalado (passos de instalação, iOS 16.4+), permissão negada (caminho nas
  configurações), chave antiga (reativar), ativo com função atual.
- **Botão "Enviar teste para este aparelho"**: envio real só para este
  aparelho, com resultado honesto ("serviço de push aceitou" ≠ "apareceu na
  tela") e instruções na tela.
- Migration `0028_push_subscriptions_hardening.sql` preparada (código não
  depende dela; aplicar após deploy).

**Passo de teste dele (só o aparelho prova):** publicar → abrir o app
instalado → Avisos → ativar/permitir → "Enviar teste" → fechar o app
(remover dos recentes) e bloquear a tela → conferir a notificação e o toque
abrindo Avisos. Prova definitiva: pedido de teste de outro aparelho com este
fechado/bloqueado. Repetir por aparelho/papel. Não Perturbe, economia de
bateria e notificações do sistema podem segurar a entrega — isso é do
aparelho, não do código.

## 4. Identidade original + rebrand (proposta)

Pesquisa anti-genérico aplicada como princípio, sem copiar marca: sair dos
defaults de IA (vidro fosco, gradiente decorativo, bento/cards uniformes,
hero centrado genérico, pill em tudo, raio único, sombra difusa) e construir
linguagem da operação real.

**Tese: "comanda no trilho".** Papel de comanda quente, tinta profunda,
verde-tempero contido (só ação/pronto) e **brasa como marcador** — o quadrado
que marca o pedido no trilho. Canto picotado, picote entre seções, preço e
número em mono tabular (carimbo da comanda), raio por função (etiqueta 6px,
controle 10px, painel 16px), profundidade de papel sobre balcão.

**Logo nova "K do trilho"** (original, SVG vetorial limpo, sem raster):
haste = trilho das comandas, braço sobe ao marcador brasa, perna sai para a
entrega; tile com canto cortado de comanda; wordmark em curvas vetoriais
(não depende de fonte do aparelho). Ativos em `public/brand/`: logo/símbolo
claro, escuro, mono e mono-branco, tile, padrão picote e guia. Favicon e
ícones PWA (192/512/maskable/apple) na mesma geometria. Aplicada em home,
logins, cadastro, convite, recuperação de senha, suspenso, shells
master/manager, erro, cardápio público, checkout/tracking, e-mails Brevo e
offline. A cor/marca do restaurante continua mandando no cardápio dele.

**Contraste AA medido (claro/escuro):** tinta/papel 15,0:1 · brasa texto
6,64:1 · brasa gráfica 5,18:1 · brasa no escuro 9,27:1 · branco/verde
6,47:1. Motion curto com `prefers-reduced-motion` respeitado.

Limites: logo/hero/cardápio não julgados no aparelho; fonte de marca segue
decisão futura (wordmark é curva; títulos usam fonte do sistema com
intenção); telas internas do manager herdam o sistema, sem redesenho página
a página nesta rodada.

## Validação

- `npm run typecheck`: limpo.
- `npm test`: **713 passaram / 3 skipped** (56 arquivos; 38 testes novos de
  métricas/nav, push app fechado e rebrand).
- `npm run build`: produção OK, rota `/api/manager/push` presente.
- Nenhum número, preço, lógica de pedido ou dado real alterado.
