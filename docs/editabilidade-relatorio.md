# Editabilidade e polimento — relatório (2026-12-15)

Sprint a partir do vídeo de reteste do Dayvidson (21:47 -03), depois da
migration 0018 aplicada ao vivo. Construído localmente, **sem push,
sem deploy, sem migration nova** (os grants da 0018 já cobrem as tabelas
de adicionais). Versão 0.9.1.

## O que o vídeo provou (ao vivo, antes deste sprint)

- Editar produto abre sem Application error.
- Estatísticas abre sem Application error.
- Grupo de adicionais "Complementos" criado, com Bacon +R$ 0,00 e
  Calabresa +R$ 3,00.
- Financeiro mostrou receita de R$ 25,90 (pedido KG-KEV8), despesa de
  R$ 200 lançada e excluída, meta de R$ 20.000 salva.
- Problemas apontados: Bacon com preço zerado sem como editar (só
  remover); formulários de criação não limpavam após salvar; gráfico
  "Receita por dia" com barra praticamente invisível; depois de criar o
  grupo, nada indicava o próximo passo (vincular ao produto).
- Som persistente **não** foi testado no vídeo.

## O que foi corrigido

### 1. Adicionais editáveis (principal)

- Grupo: "Editar grupo / remover" em cada cartão — nome, mín., máx. e
  obrigatório editáveis, com a mesma validação mín<=máx e mensagem
  específica no servidor.
- Opção: "Editar opção / remover" em cada item — nome, preço extra e
  disponibilidade editáveis. O Bacon de R$ 0,00 vira R$ 5,00 sem remover
  e recriar; vínculos e histórico ficam intactos.
- Preço extra zero continua permitido (adicional grátis é legítimo).
- Remover grupo/opção agora exige marcar a confirmação (antes era um
  clique só).
- Backend: `updateAddonGroup`/`updateAddonOption` filtram por id +
  tenant da sessão + não deletado; tenant nunca vem do formulário;
  auditoria `addon_group.update`/`addon_option.update` (criar/remover
  também passaram a auditar). Staff continua somente leitura.

### 2. Formulários que não limpavam

- Novo componente `ResettableForm`: a server action redireciona com um
  token novo em `?saved=` a cada sucesso e o formulário de criação
  limpa (opção de adicional, grupo novo, lançamento financeiro). Em
  erro de validação o token anterior é preservado e **nada é apagado**,
  para corrigir sem redigitar.
- O token tem escopo: criar opção num grupo limpa só o formulário
  daquele grupo.
- Financeiro também preserva o período selecionado (Hoje/7d/30d/Mês)
  após lançar, editar, excluir ou salvar meta — antes voltava ao mês.

### 3. Vincular grupo ao produto descobrível

- Cartão de ajuda e cada grupo dizem o próximo passo: Cardápio >
  Editar produto > Grupos de adicionais vinculados, com link direto.
- Cada grupo mostra "Vinculado a: <produtos>" ou "Ainda não vinculado
  a nenhum produto" com o atalho. Vincular/desvincular na edição do
  produto já existia e foi conferido no código; o pedido precifica
  adicionais do banco, então o total reflete o preço editado.

### 4. Gráfico do Financeiro

- Causa: a barra tinha altura em % de uma coluna sem altura fixa, então
  colapsava. Agora a área do gráfico tem altura fixa (h-24), a barra é
  proporcional ao maior dia com mínimo visual de 10% quando há receita,
  o valor aparece no topo (períodos de até 14 dias ou no maior dia) e o
  `title` mostra data e valor exatos. Dia sem receita continua sem barra.

### 5. Som persistente (código, não ao vivo)

- Verificado no código: a preferência é salva por restaurante no
  localStorage, restaurada ao recarregar, e o aviso "toque ou clique
  uma vez na tela" aparece quando está ligado mas o navegador ainda não
  liberou o áudio. Nenhuma falha encontrada; continua **pendente o
  teste ao vivo** dele.

## Auditoria de editabilidade do Manager

| O que se cria | Edita? | Observação |
|---|---|---|
| Categorias | Sim | nome, ordem, ativa; excluir e restaurar |
| Produtos | Sim | nome, preço, descrição, disponível, destaque, imagens, grupos vinculados |
| Grupos de adicionais | **Agora sim** | nome, mín/máx, obrigatório |
| Opções de adicional | **Agora sim** | nome, preço extra, disponibilidade |
| Mesas / QR | Sim | número e rótulo; token/QR impresso não muda |
| Identidade | Sim | template, cores, tipografia, logo/banner (trocar/remover) |
| Configurações / pedidos | Sim | contato, horários, taxa, mínimo, tempo, aceitar pedidos |
| Lançamentos financeiros | Sim | tipo, data, descrição, categoria, valor |
| Meta mensal | Sim | salvar ou remover (vazio) |
| Domínio customizado | Não, de propósito | cancelar a solicitação e pedir outro; editar domínio solicitado geraria verificação confusa |
| Ticket de suporte | Não, de propósito | já enviado é histórico; abre-se um novo |
| Assinatura | Somente leitura | cobrança/edição é a Fase 8 (Asaas) |
| Pedido recebido | Status sim, itens não | itens/preços são snapshot do que o cliente pediu |

## Testes

- `npm run typecheck` — passou.
- `npm run build` — passou (`/manager/addons`, `/manager/finance` dinâmicas).
- `npm run test:isolation` — **139 passaram, 3 skipped** (live). 15 novos
  em `tests/isolation/editability.test.ts`: edição de grupo/opção
  (validação, preço zero permitido, negativo recusado), isolamento
  estático (tenant da sessão, auditoria, confirmação de remoção),
  limpeza de formulário, cálculo de barras, som persistente (código).
- Adaptador `@cloudflare/next-on-pages` em cópia
  `~/workspace/proactivity/scratch-editavel/` — **exit 0**, cópia apagada.
- Smoke local: `/` 200; `/manager/addons`, `/manager/finance` e
  `/manager/orders` 307 para login sem sessão.

## Roteiro de reteste curto (após aprovação, push e deploy)

Sem migration nova para aplicar.

1. Adicionais > Complementos > Bacon > **Editar opção**: preço 5,00,
   salvar. Conferir "+R$ 5,00" na lista e o formulário de nova opção limpo.
2. Editar o grupo Complementos (ex.: máx. 2) e tentar mín. 3/máx. 2 para
   ver a mensagem específica sem apagar o que foi digitado.
3. Vincular Complementos ao X-Burger em Cardápio > Editar produto;
   voltar em Adicionais e ver "Vinculado a: X-Burger Teste".
4. Pedir pelo QR da Mesa 1 marcando Bacon: total = X-Burger + R$ 5,00.
5. Financeiro: lançar uma despesa e ver o formulário limpar mantendo o
   período; gráfico com a barra do dia visível e valor no topo.
6. Pedidos: ligar o som, recarregar a página e confirmar que continua
   ligado (com o aviso de toque, se o navegador pedir).
