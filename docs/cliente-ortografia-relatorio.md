# Sprint cliente + ortografia — relatório (2026-12-16, v0.25.0)

Origem: feedback real da Fábia Vitória (garçom recém-ativada) no teste
de 2026-12-16 21:52 -03, repassado pelo Dayvidson:

1. Na aba do cliente não aparecia de princípio onde acompanhar em
   que processo estava o pedido.
2. Faltava opção de observação do tipo "meu pedido veio faltando
   algo".
3. Corrigir erros de ortografia de tudo relacionado ao site, até os
   e-mails enviados — o e-mail de convite dela veio sem acentos
   ("Ola", "Voce", "ate", "peca", "nao").

Sem push/deploy nesta entrega. **Sem migration**: o relato reusa
auditoria (`audit_logs`) + notificações existentes, e o
acompanhamento visível vive no aparelho do cliente (token é a
chave, sem login obrigatório).

## 1. Acompanhamento visível do cliente

- Ao concluir a compra, o pedido fica **salvo no aparelho**
  (`katagrowth-active-order-<slug>` + histórico
  `katagrowth-order-history`, até 10 pedidos). Abrir o link de
  acompanhamento também salva.
- **Faixa persistente "Acompanhar pedido KG-XXXX · Preparando"**
  fixa no topo do cardápio enquanto houver pedido ativo, com botão
  "Ver andamento" levando ao acompanhamento em um toque. Atualiza a
  etapa a cada 15s com a aba visível; pedido concluído/cancelado
  continua visível por até 24h com botão de fechar; token inválido
  limpa o salvo sozinho. A faixa de mesa e as categorias grudam
  abaixo dela (altura publicada em `--active-order-h`), sem
  sobreposição nem rolagem horizontal.
- **"Meus pedidos"** na barra da conta (logado ou convidado, quando
  há pedidos salvos): lista os recentes deste aparelho com etapa
  atual e data/hora; toque abre o acompanhamento de cada um.
  Limite honesto: é o histórico **deste aparelho** — pedidos feitos
  em outro celular não aparecem (não há vínculo pedido↔conta no
  banco hoje; criar esse vínculo é decisão de produto/migration
  futura, não foi inventado).
- Acompanhamento com etapas em linguagem simples por modo
  (Recebido → Aceito → Preparando → Saiu para entrega / Pronto para
  retirar / A caminho da mesa → Entregue), data/hora do pedido e
  "há X min" atualizando, além do polling que já existia.

## 2. Observação/problema do pedido

- No acompanhamento, seção **"Faltou algo ou houve um problema?"**
  com opções rápidas (**Faltou um item**, **Veio item errado**,
  **Chegou frio**, **Outro problema**) + texto livre (obrigatório
  só em "outro", até 500 caracteres). Enviável durante o andamento
  e depois da entrega; pedido cancelado não aceita (o motivo do
  cancelamento já é o registro).
- Registro na **auditoria** (`order.issue_reported`, com categoria,
  mensagem e data/hora) e **aviso no sino + push** para
  dono/gerente/atendente (`order_issue`, urgente enquanto não
  lido). No painel de Pedidos, o card ganha **destaque visível**
  "Problema relatado pelo cliente: ..." só para
  dono/gerente/atendente.
- Cliente vê "Relato enviado ao restaurante" com data/hora e pode
  **corrigir** (enviar de novo substitui o relato que vale; o
  histórico fica na auditoria). Anti-spam: no máximo 5 envios por
  pedido e reenvio idêntico não apita de novo. Avaliação existente
  nunca é apagada por um relato. Token continua a única chave —
  nenhum pedido de outro cliente é exposto.

## 3. Ortografia completa

- Varredura pt-BR de todas as telas, mensagens de erro/validação,
  textos gerados (acompanhamento, próximo passo, avisos, push),
  WhatsApp do convite e e-mails: acentos, crase ("acesso à
  equipe"), concordância pontual ("Conclua-a"). Cerca de 200 textos
  visíveis corrigidos; comentários do código acompanharam.
- **E-mail de convite** agora abre com "Olá", "Você foi
  cadastrado(a)", "vale até ... peça um novo", "se você não
  esperava" e tem **botão "Aceitar convite e criar senha"** com o
  link como reserva para copiar e colar. Assunto e corpo do aviso
  de convite aceito revisados.
- Exceções internas documentadas (não são texto para pessoas):
  padrões que corrigem avisos antigos na exibição
  (`notifications/service.ts`), chaves de navegação
  (`operacao`/`administracao` em `nav-groups.ts`) e o token interno
  do formulário salvo (`lancamento`).
- Seed de planos/templates já estava acentuado; conferido.
- Teste novo trava a varredura: nenhuma string visível do `src` com
  erro conhecido da lista (Ola, Voce, nao, ate, peca, configuracao,
  estao, cardapio, avaliacao, funcionario, garcom, balcao, ...).

## Preservado

Checkout, pagamento apenas registrado, cancelamento dos dois
lados, avaliação 1–5, alerta global, permissões por papel,
claro/escuro AA, responsivo sem rolagem horizontal, polling leve.

## Testes

- typecheck limpo; build limpo.
- `test:isolation`: **475 passaram, 3 pulados** (10 novos em
  `cliente-ortografia.test.ts`; expectativas antigas atualizadas só
  onde o texto foi acentuado ou a faixa de mesa mudou de âncora).
- Adaptador Cloudflare em cópia `scratch-cliente`: **exit 0**
  (build concluído em `.vercel/output`); cópia apagada.
- Smoke local: `/`, `/manager/login` e `/menu/cantina-teste` 200.

## Critérios de pronto (teste do Dayvidson/Fábia no aparelho)

1. Fazer um pedido, voltar ao cardápio: faixa "Acompanhar pedido"
   visível sem procurar, etapa mudando conforme o painel avança.
2. "Meus pedidos" lista o pedido com a etapa; toque abre o
   acompanhamento.
3. No acompanhamento, relatar "Faltou um item" com detalhe: sino
   apita para dono/atendente, card do pedido mostra o destaque, e
   o cliente vê o relato enviado com opção de corrigir.
4. Cadastrar um funcionário de teste: e-mail de convite acentuado,
   com botão, chegando na caixa de entrada.
5. Nenhuma tela com texto sem acento no passeio claro/escuro.
