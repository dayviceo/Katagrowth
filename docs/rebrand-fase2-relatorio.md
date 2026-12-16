# Rebrand fase 2 — Pedidos Ativos, pagamento, Mais, Avisos e cupom (2026-12-16)

Liberada pelo Dayvidson em 2026-12-16 20:23 -03 ("continue pra fase 2"),
sobre os tokens da fase 1 + varredura dark (v0.23.1). Versão 0.24.0,
construída localmente, **sem push/deploy/migration** — aguardando
aprovação e reteste no aparelho. Claro/escuro AA, responsivo
celular/tablet/desktop, sem overflow, função/permissão/alerta
global/polling leve intactos, dado real apenas, nenhum botão morto.

## 1. Pedidos Ativos
- Abas por canal real com contador de abertos: Todos, **Mesas**,
  **Delivery**, **Retirada** e Fechados. **Comandas não existe no
  modelo — nenhuma aba inventada.** Contador só na carga completa
  (com filtro de status a carga é parcial e contar seria mentira).
- Filtros de status: Todos, Novo, Aceitos, Preparando, Pronto,
  **Atrasados** (Fechados: Concluídos/Cancelados). Atrasado = pedido
  aberto esperando além do limiar: `etaMinutes` configurado nas
  configurações de pedidos, senão 30 min (`LATE_AFTER_MINUTES`); a
  tela diz o limiar em texto. `?status=atrasados` nunca vai ao banco
  como status.
- Grade compacta de mesas: número grande, status colorido por token,
  tempo decorrido e selo de atraso; toque rola até o card do pedido.
- Cards com tempo decorrido e selo "Atrasado · há X"; busca,
  abertos-primeiro, telefone só no detalhe, ações por papel, cancel
  modal e reatribuição preservados.
- **Ações rápidas** honestas (sem "+ Novo" falso, não há criação
  manual de pedido): compartilhar/abrir cardápio, QR Codes das mesas
  (dono/gerente/atendente), ir para a Cozinha (quem tem acesso).

## 2. Pagamento em um toque
- Botão "Registrar pagamento" no pedido (dono/gerente/atendente;
  garçom/entregador/cozinha não veem nem executam — trava na UI e no
  servidor) abre folha com total da conta e Pix, Cartão de Crédito,
  Cartão de Débito, Dinheiro, Outros. Toque registra.
- Restrição real sem migration: o banco aceita `payment_method` só
  pix/cash/card (check da 0016). Crédito/débito gravam `card`;
  **Outros não vira mentira** — `payment_method` fica como está e a
  forma exata vai na auditoria `order.payment_registered`
  (`after.method_exact`, total, código, papel). Separar
  crédito/débito no banco é migration futura, decisão dele.
- Sem cobrança online e sem desconto (não existe regra de desconto;
  "Aplicar Desconto" fora, documentado). Pedido cancelado recusado;
  método fora da lista fechada recusado; pedido conferido no tenant.

## 3. Menu Mais agrupado + sidebar + barra inferior
- Grupos só com telas existentes, filtrados pelo papel:
  **Operação** (Dashboard, Pedidos, Cozinha, Garçom, Entregas,
  Suporte), **Financeiro** (Financeiro, Estatísticas, Assinatura),
  **Administração** (Equipe, Cardápio, Adicionais, Identidade, QR
  Codes, Domínios, Configurações). Item fora dos grupos cai em
  "Outras telas" — nunca some.
- Folha Mais agrupada e sidebar desktop agrupada igual; ativo
  marcado, fecha X/fundo/Escape, foco devolvido, badge de pedidos
  preservado.
- **Botão central de ação rápida**: só para quem tem muitas telas
  (dono/gerente/atendente) — barra Dashboard, Pedidos, [+ Ações],
  Mais, Avisos; folha com atalhos reais (pedidos abertos, Cozinha,
  QR das mesas, Avisos). Cozinha sai da barra desse perfil, mas
  segue no Mais e na ação rápida. Garçom/entregador/cozinha sem
  botão central: barra direta como antes.

## 4. Avisos
- Redesenhado nos tokens: chip de não lidos sem cor fixa, chip
  honesto de pedidos pedindo ação agora, escala com selo do estado
  do turno, lista com rótulo do tipo, urgência só para atribuição
  não lida dentro do prazo, vencido rebaixado com selo Expirado,
  acentos, marcar todos como lidos, estado vazio leve.

## 5. Cupom térmico 58/80mm
- Botão "Imprimir cupom" no pedido (todos os papéis do painel, só
  leitura): folha com escolha 58mm/80mm e Imprimir via navegador.
  Cupom só do pedido real: loja, código, mesa/canal, data/hora
  America/Sao_Paulo, cliente (nome), itens/adicionais/observações,
  subtotal, taxa, total, pagamento registrado. **Telefone nunca no
  cupom** (papel circula e é descartado).
- CSS de impressão isola o cupom (portal no body, `@media print`
  esconde o resto, `@page` na largura escolhida, preto no branco,
  mono). Honesto na tela: imprime na impressora instalada no
  aparelho — Bluetooth/USB/rede dependem dela, sem integração
  direta prometida.

## Testes
- typecheck limpo; build limpo.
- `test:isolation`: **465 passaram, 3 pulados** — 16 novos
  (`rebrand-fase2.test.ts`: abas só canal real, contadores,
  atrasado/limiar, pagamento permissão/mapeamento/auditoria, menu
  agrupado só telas existentes, ações rápidas por papel, cupom
  58/80 e telefone fora, avisos sem cor fixa).
- Adaptador Cloudflare em cópia `scratch-fase2`: **exit 0**, cópia
  apagada. Smoke local: `/`, `/manager/login`, `/menu/cantina-teste`
  200.
- Histórico da skill UX/UI e `decisoes.md` atualizados.

## Critérios de aprovação (reteste no aparelho)
Pedidos Ativos com abas/contadores e grade de mesas em 360px nos
dois temas; filtro Atrasados; registrar pagamento em um toque como
dono e confirmar que garçom não vê; menu Mais agrupado e botão
central sem espremer a barra; Avisos legível no escuro; imprimir
cupom 58 e 80mm na impressora real (ou prévia do navegador) só com
o cupom na página. Nada aprovado antes do teste dele.

## Fora desta fase (decisão de produto)
Comandas, caixa/PDV, estoque, fiados, desconto, criação manual de
pedido, integração direta com impressora e separar crédito/débito
no banco (migration) — não existem hoje, sem botão morto.
