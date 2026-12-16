# E-mail automático gratuito (Brevo) — relatório

Data: 2026-12-16. Pedido do Dayvidson: resolver o envio automático de
e-mail/WhatsApp/SMS ignorando qualquer opção paga. Versão 0.12.1.
**Sem push, sem deploy, nenhuma conta externa criada** — aguardando
aprovação. Sem migration nova (justificativa abaixo).

## Resumo em uma frase

O convite de funcionário agora pode ir **por e-mail automaticamente e
de graça** via Brevo (plano free), assim que o Dayvidson criar a conta
gratuita, verificar o remetente e colar duas variáveis no Cloudflare
Pages. WhatsApp automático e SMS automático **não foram ligados** —
não existe caminho gratuito honesto para eles (detalhes abaixo), e o
WhatsApp manual do dono (link wa.me com mensagem pronta) continua.

## Comparação gratuita honesta

| Canal | Gratuito de verdade? | Decisão |
|---|---|---|
| **Brevo (e-mail)** | Sim: plano free com API transacional e SMTP, remetente verificado, limite diário do plano free (referência atual: 300 e-mails/dia — **conferir na página oficial de preços do Brevo antes de confiar no número**, planos mudam; conta nova pode passar por aprovação do Brevo antes de enviar) | **Escolhido e implementado** |
| Resend (e-mail) | Plano free existe, mas para enviar a terceiros exige domínio verificado; sem domínio, só envia para o próprio e-mail da conta | Não escolhido agora; vira opção quando o domínio katagrowth.com.br estiver ativo/verificado |
| Gmail SMTP (senha de app) | Gratuito, mas é conta pessoal: limites baixos, risco de bloqueio por uso automatizado, remetente é o Gmail pessoal (ruim para produto vendido a restaurante) | Documentado como alternativa **não recomendada**; não implementado |
| WhatsApp oficial (Meta Business) | Exige conta Meta Business, número dedicado, templates aprovados e conversas (principalmente marketing) são **pagas** | Ignorado por ser pago, como pedido |
| WhatsApp não oficial (Baileys / whatsapp-web.js) | "Gratuito", mas viola os termos do WhatsApp, risco real de banimento do número e exige servidor sempre ligado segurando a sessão | **Não implementado** — risco para o número do dono/restaurante |
| SMS | Não existe SMS automático gratuito confiável; todo provedor sério cobra por mensagem | **Não implementado**, nem trial pago sugerido |

## O que foi implementado

- `src/modules/email/brevo.ts` (novo, server-only, edge-compatible):
  envio via `fetch` para a API transacional do Brevo
  (`POST https://api.brevo.com/v3/smtp/email`, header `api-key`), sem
  SDK e sem SMTP no runtime. Monta o e-mail do convite em português
  (nome do restaurante, função, link, validade; HTML escapado + texto)
  e o aviso de convite aceito para o dono. Nunca lança exceção:
  retorna `sent` / `failed` / `not_configured` com motivo legível e o
  `messageId` do Brevo quando aceito. A chave nunca aparece em erro,
  tela ou log.
- `sendInviteAutomatically` (estrutura plugável que já existia em
  `src/modules/team/invite.ts`) agora envia de verdade por e-mail
  quando `BREVO_API_KEY` + `EMAIL_FROM` estão configurados. Canal SMS
  retorna sempre "não ligado" com o motivo honesto.
- **Ao cadastrar funcionário e ao gerar novo link** (actions da tela
  Equipe), o sistema tenta o e-mail automaticamente e registra o
  resultado. **Falha de e-mail nunca bloqueia o convite**: link
  copiável e WhatsApp manual continuam, e a tela diz o que houve.
- **Registro sem migration nova**: o resultado vai para `audit_logs`
  (`team.invite.email_sent` / `email_failed` / `email_not_configured`,
  com destinatário, motivo e messageId). A tabela já existe, já tem
  RLS por tenant e grants; criar coluna nova no membro só duplicaria
  isso. Por isso **não há migration 0022** neste sprint.
- **Tela Equipe honesta**: cartão no topo dizendo se o e-mail
  automático está LIGADO ou DESLIGADO (e como ligar), banner após
  cadastrar/gerar link com o resultado real ("e-mail enviado" /
  "falhou" / "desligado"), e nota no funcionário pendente com a última
  tentativa (data e motivo).
- **Convite aceito avisa o dono por e-mail** pelo mesmo canal
  (best-effort: sem configuração ou com falha, nada quebra; o e-mail
  do dono vem do Auth no servidor, nunca de dado do cliente). O aviso
  dentro do app (sino) continua existindo em paralelo.
- `.env.example` só com nomes: `BREVO_API_KEY=` e `EMAIL_FROM=`
  (remetente verificado, formato `KataGrowth <convites@dominio>` ou
  só o e-mail). As variáveis antigas `INVITE_EMAIL_*`/`INVITE_SMS_*`
  foram removidas do exemplo.

## Limites e honestidade

- Sem as duas variáveis, **nada muda**: comportamento atual, tela diz
  que está desligado e como ligar. Nenhum envio é fingido.
- O limite é o do plano free do Brevo (referência: 300/dia,
  compartilhado entre convites, avisos e — se ligar o SMTP abaixo —
  e-mails do Supabase Auth). Para restaurante pequeno, sobra; se um
  dia estourar, o envio falha com motivo na tela e o link continua.
- Remetente precisa ser **verificado** no Brevo. Com domínio próprio
  autenticado (SPF/DKIM/DMARC no DNS) a entrega é melhor; com e-mail
  pessoal verificado funciona, mas pode cair mais em spam. Quando o
  domínio katagrowth.com.br estiver ativo, autenticar o domínio no
  Brevo é o passo de qualidade.
- Não testado ao vivo: sem conta Brevo/chave, o envio real só se prova
  depois da ativação abaixo (testes usam fetch injetado).

## Passo a passo de ativação (Dayvidson, gratuito)

1. Criar conta gratuita em brevo.com (sem cartão). Se o Brevo pedir
   aprovação da conta para enviar, aguardar o e-mail deles.
2. Verificar o remetente: em **Settings → Senders, Domains & IPs →
   Senders**, adicionar o e-mail que vai aparecer como remetente
   (ex.: um e-mail seu) e clicar no link de confirmação que o Brevo
   manda. Melhor ainda, quando puder: autenticar o domínio
   katagrowth.com.br na aba Domains (registros DNS que o Brevo mostra).
3. Gerar a chave de API: **Settings → SMTP & API → API keys → Generate
   a new API key**, nome `KataGrowth`. Copiar a chave (começa com
   `xkeysib-`). **Nunca mandar a chave no chat.**
4. Colar no Cloudflare Pages: projeto **katagrowth → Settings →
   Variables and secrets** (Production): `BREVO_API_KEY` como
   **Secret** com a chave, e `EMAIL_FROM` com o remetente verificado
   (ex.: `KataGrowth <seu-email-verificado>`). Depois, novo deploy
   (Retry deployment) para as variáveis valerem.
5. Testar: cadastrar um funcionário fictício com um e-mail seu na tela
   Equipe. O banner deve dizer "e-mail enviado automaticamente" e o
   e-mail chega com o link do convite. Se falhar, a nota no
   funcionário mostra o motivo (remetente não verificado e chave
   errada são os mais comuns).

## Bônus: mesmo Brevo como SMTP do Supabase Auth (só documentação)

Isso resolve o limite baixo de e-mails do Supabase (o 429 que travou o
cadastro do garçom): confirmação de conta e recuperação de senha
passam a sair pelo Brevo, dentro do mesmo limite gratuito diário.

1. No Brevo: **Settings → SMTP & API → SMTP**, gerar uma **chave SMTP**
   (é diferente da chave de API; anotar login SMTP mostrado na tela).
2. No Supabase: projeto katagrowth-food → **Authentication → Emails /
   SMTP Settings** (ou Project Settings → Auth): ligar **Custom SMTP**
   e preencher: host `smtp-relay.brevo.com`, porta `587`, usuário =
   login SMTP do Brevo, senha = chave SMTP, remetente = mesmo e-mail
   verificado, nome do remetente `KataGrowth`. Salvar.
3. Testar com "Esqueci minha senha" para um e-mail seu.
4. Atenção: os e-mails do Auth passam a contar no mesmo limite diário
   gratuito do Brevo. E a recomendação anterior continua valendo:
   para funcionário convidado por link, desligar o "Confirm email"
   evita a etapa inteira — decisão do Dayvidson.

## Testes

- `npm run typecheck`: limpo.
- `npm run test:isolation`: **199 passaram, 3 pulados** (live).
  Novos em `tests/isolation/email-automatico.test.ts` (11): montagem
  do e-mail (restaurante/função/link/validade, HTML escapado), aviso
  ao dono, parse do remetente, sem chave não envia nem chama fetch,
  SMS nunca envia, sucesso registra messageId e chama o endpoint
  certo, falha HTTP e falha de rede viram `failed` sem exceção e sem
  vazar a chave, integração estática (actions registram auditoria,
  tela mostra ligado/desligado, `.env.example` sem chave).
- Build, adaptador Cloudflare em cópia e smoke: ver resumo da entrega.

## Arquivos

- Novos: `src/modules/email/brevo.ts`,
  `tests/isolation/email-automatico.test.ts`, este relatório.
- Alterados: `src/modules/team/invite.ts` (plug ligado ao Brevo),
  `src/modules/team/service.ts` (novo link retorna o membro; aviso ao
  dono por e-mail), `src/app/(manager)/manager/team/actions.ts`
  (tentativa + auditoria), `src/app/(manager)/manager/team/page.tsx`
  (cartão ligado/desligado, banner e nota), `InviteLinkActions.tsx`
  (texto), `.env.example`, `docs/architecture/decisoes.md`,
  `package.json` (0.12.1), teste antigo de convite (expectativa
  atualizada de Resend para Brevo).
