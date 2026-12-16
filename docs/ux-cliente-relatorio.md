# UX do cliente — correções do vídeo delivery/retirada (2026-12-15)

Sprint local, **nada pushado, nenhum deploy, migration não aplicada**.
Versão 0.10.0. Aguardando revisão/aprovação do Dayvidson.

## O que o vídeo/print provou ao vivo (antes do sprint)

- Pedido **delivery KG-F2CW** (X-Burger + Batata, R$ 37,90, endereço e
  telefone) caiu no painel e avançou até concluído.
- Pedido **retirada KG-STBD** cancelado pelo restaurante.
- **Som de pedido novo persiste após F5** sem precisar clicar —
  funcional, confirmado por ele.
- Problemas vistos: rolagem infinita desorganizada; voltar no checkout
  saiu do site para outra aba (YouTube), carrinho sobreviveu mas
  nome/telefone/endereço se perderam e foram redigitados; categoria
  Combos vazia como seção vazia; no Premium, nome sobrepõe o texto do
  banner e logo sobrepõe o subtítulo; cards "Sem foto" enormes no
  celular; acompanhamento cancelado sem botão de voltar; conclusão sem
  tela própria/avaliação; cancelamento só do restaurante e com
  checkbox "confirmo" ao lado do botão; mesa só visível no topo.

## Correções entregues

1. **Menu organizado** — barra fixa com busca, chips de categoria
   (rolagem horizontal, tocar rola até a seção, seção visível
   destacada via IntersectionObserver) e alternância **Lista/Grade**
   do cliente, preferência salva por restaurante no aparelho, nos 4
   templates (padrão: Fast Food grade, demais lista). Barra de
   carrinho fixa com itens/total/mesa mantida. **Categoria sem produto
   visível não aparece** (Combos vazia some). **"Sem foto" compacto**
   em lista e grade. **Premium sem sobreposição**: banner limpo,
   logo sobrepõe só a borda, nome/subtítulo abaixo em texto escuro.
2. **Dados salvos no aparelho** — perfil global (nome/telefone/
   endereço/referência) pré-preenche delivery/retirada após o primeiro
   pedido, editável, com **"Apagar meus dados salvos"**; nunca vai ao
   servidor além do próprio pedido. Máscara/validação de telefone BR
   e **erros inline por campo**.
3. **Voltar sem perder nada** — rascunho do checkout por restaurante
   (modo, campos, pagamento, observação e chave de idempotência)
   persistido a cada digitação; botão **"Continuar comprando"** no
   topo e no fim do checkout; **voltar do navegador fecha o modal**
   em vez de sair do site; sair e voltar pelo link restaura tudo.
4. **Mesa sempre visível** — faixa fixa "Mesa N — pedido para esta
   mesa" no menu, carrinho e checkout (barra de categorias gruda
   abaixo dela); delivery/retirada também mostram o modo fixo no
   checkout. Último cardápio (com mesa/QR) salvo para voltar certo.
5. **Acompanhamento completo** — título/mensagem por status;
   **concluído** vira tela de conclusão (✓, agradecimento, resumo,
   **avaliação 1–5 estrelas + comentário opcional, uma vez, gravada
   de verdade**, **Voltar ao cardápio**, **Pedir de novo** com preços
   atuais do banco e itens indisponíveis pulados com aviso);
   **cancelado** com tela própria, quem cancelou/motivo e volta.
   Polling para nos estados finais.
6. **Cancelamento dos dois lados com modal** — cliente cancela pelo
   acompanhamento enquanto **"recebido"**, modal "Tem certeza?" com
   motivo opcional; depois de aceito, sem botão e texto honesto.
   Restaurante: checkbox removido, **Cancelar abre modal** com motivo
   opcional (cliente vê); avançar status continua direto. Backend
   valida token/tenant/status com guarda anti-corrida, histórico e
   auditoria. Manager mostra quem cancelou, motivo e avaliação.
7. **Extras** — taxa/mínimo visíveis antes de confirmar (inclui
   "faltam R$ X"), Escape fecha modais, foco inicial e aria nos
   modais/chips/estrelas, estado vazio do carrinho com volta.

## Migration 0019 (arquivo, idempotente)

`supabase/migrations/0019_ux_cliente.sql`: `rating`,
`rating_comment`, `rated_at`, `cancel_reason`, `cancelled_by`,
`cancelled_at` em `orders`. **Sem grant anon** — escrita do cliente
via service_role com token validado, como a criação (0016).
**Aplicar junto do deploy**: leitura do painel/acompanhamento e
avanço de status toleram deploy antes dela, mas avaliar e cancelar
com registro só funcionam depois de aplicar.

## Testes reais

- `typecheck` ✅ · `build` ✅ (`/menu/[domain]` 10,6 kB,
  `/pedido/[token]` 5,18 kB, `/manager/orders` 2,17 kB)
- `test:isolation`: **155 passaram, 3 skipped** — 16 novos em
  `ux-cliente.test.ts` (categoria vazia escondida, lista/grade,
  perfil/rascunho, último cardápio interno, telefone, validação
  inline, cancelamento só em received, avaliação 1–5 uma vez,
  modal sem checkbox, migration sem anon) + 3 testes antigos
  atualizados (toolbar, grade no Minimal, faixa de mesa no browser,
  filtro sem categoria vazia)
- Adaptador next-on-pages em cópia `scratch-ux/`: **exit 0**
  (build 12,47s, envs placeholder, sem `.env.local`), cópia apagada
- Smoke local: `/` 200, `/manager/orders` 307→login,
  `/pedido/<token>` 200, menu inexistente 200, rating inválida 400.
  Cancelamento local retornou 500 honesto porque o ambiente local não
  tem `SUPABASE_SERVICE_ROLE_KEY` (produção tem, desde 2026-12-15).

## Limites honestos

- Perfil/rascunho/preferências vivem **só naquele aparelho/navegador**;
  trocar de celular ou limpar dados do navegador apaga. Sem login de
  consumidor nesta entrega.
- Voltar do navegador é interceptado enquanto o modal está aberto;
  se o cliente fechar a aba/app, o rascunho continua salvo e volta ao
  reabrir o link, mas não há como impedir o fechamento.
- "Pedir de novo" adiciona ao carrinho existente (não substitui) e o
  cliente revisa antes de enviar; preços são os atuais, podem diferir
  do pedido original.
- Avaliação é interna (Manager vê estrelas/comentário); não há página
  pública de avaliações nem média exibida no menu nesta entrega.

## Roteiro de reteste no celular (após aprovação/push/deploy + 0019)

1. Abrir o menu: chips de categoria fixos, tocar em Bebidas rola até
   lá; Combos vazia não aparece; alternar Lista/Grade e recarregar —
   preferência fica. "Sem foto" compacto. Premium sem texto sobreposto.
2. QR da Mesa 1: faixa "Mesa 1" visível rolando, no carrinho e no
   checkout.
3. Delivery: digitar nome/telefone/endereço, tocar **Continuar
   comprando**, voltar ao carrinho — dados lá. Apertar **voltar do
   celular** com o checkout aberto — fecha o modal, não sai do site.
   Fechar e reabrir o link — dados lá.
4. Enviar pedido delivery; fazer outro pedido — dados pré-preenchidos;
   testar "Apagar meus dados salvos".
5. Pedido novo: **Cancelar pedido** no acompanhamento → modal →
   confirmar → tela de cancelado com **Voltar ao cardápio** e
   **Pedir de novo**. Repetir aceitando antes no Manager: botão some.
6. Concluir um pedido: tela de conclusão, avaliar 5 estrelas com
   comentário, recarregar — avaliação fica, sem avaliar de novo.
   Manager mostra estrelas/comentário e, nos cancelados, quem/motivo.
7. Manager: **Cancelar** abre modal (sem checkbox), motivo aparece
   para o cliente.
