# Convite, contas e alerta de operacao — relatorio (2026-12-16)

Sprint a partir do relato/video do Dayvidson em 2026-12-16 02:28 -03.
Construido local, versao 0.12.0. **Sem push, sem deploy, migration
0021 nao aplicada** — aguardando aprovacao.

## Diagnostico do erro dele (confirmado no Supabase)

- A conta do funcionario **foi criada** as 02:16. Provedor Email
  habilitado, **"Confirm email" LIGADO**, confirmacao enviada e
  usuario nao confirmado. Provedor **Google DESABILITADO**.
- As 02:20, logs com **429 `over_email_send_rate_limit`**: o limite
  gratuito de envio de e-mails do Supabase estourou nas retentativas.
- Ou seja: cadastro funcionou, faltou confirmar o e-mail, e a tela so
  dizia "Nao foi possivel criar a conta". Nenhum e-mail de convite
  chegou porque **o sistema nao enviava e-mail nenhum** — era so
  registro interno.

### Decisao dele: Confirm email ligado ou desligado?

- **Recomendado para funcionario convidado por link: DESLIGAR**
  (Authentication > Providers > Email > Confirm email). Pros: o link
  do convite ja prova que a pessoa recebeu o convite do dono; some o
  passo que travou, some o estouro do limite gratuito de e-mails, e o
  funcionario entra na hora. Contras: conta de cliente criada sem
  convite tambem entra sem provar o e-mail (risco baixo: conta de
  cliente so pre-preenche checkout; acesso a restaurante continua
  exigindo convite do dono com o mesmo e-mail).
- **Manter ligado + SMTP proprio** (ex.: Resend com dominio
  verificado): pros: e-mail provado para todos; contras: mais um
  servico para configurar/pagar quando crescer, e o funcionario
  continua dependendo de abrir o e-mail.
- Sem decidir nada, o fluxo agora guia: conta criada -> confirme no
  e-mail -> entre, com botao de reenviar e aviso do limite por hora.

## O que foi entregue

1. **Erro transparente** (`src/lib/auth/auth-errors.ts`): mapeia
   e-mail ja existe (incl. usuario "fantasma" sem identities), rate
   limit 429, senha fraca, confirmacao pendente, credencial invalida,
   Google desligado, cadastro desligado, e-mail invalido, link
   expirado, rede. Mensagem especifica + proxima acao em login,
   cadastro, convite e conta de cliente. Reenvio de confirmacao com
   aviso do limite.
2. **Convite com link** (principal): cadastro em Equipe gera token
   seguro (banco guarda so o SHA-256), validade 7 dias, campo
   telefone/WhatsApp. Tela Equipe mostra **Copiar link do convite** e
   **Enviar no WhatsApp** (wa.me com mensagem pronta; quem envia e o
   dono — honesto, nao e automatico) e **Gerar novo link** (invalida o
   anterior). Pagina publica `/convite/[token]`: restaurante, funcao,
   nome/e-mail/telefone pre-preenchidos, confirmar dados + criar senha
   ou Google; ativa e cai na tela da funcao. Expirado/usado/invalido/
   desativado com tela honesta. E-mail/SMS automaticos: estrutura
   plugavel **desligada** (`sendInviteAutomatically`), documentado.
3. **Login com Google**: botao no login/cadastro do funcionario, no
   convite e na conta de cliente; `/auth/callback` troca o code, ativa
   convite pelo e-mail e volta ao destino. Provedor desligado vira
   mensagem honesta, sem botao morto silencioso.
4. **Cliente convidado ou conta**: barra discreta no cardapio
   ("Pedindo como convidado — conta e opcional", Entrar/Criar conta).
   Conta (`/cliente/login`, `/cliente/cadastro`, Google ou senha)
   pre-preenche o checkout via `customer_profiles` + perfil do
   aparelho e guarda o perfil apos o pedido. Convidado pede igual,
   sem nenhuma tela falsa. Historico de pedidos da conta ficou fora
   deste sprint (documentado abaixo).
5. **Escala + avisos no app**: dono define dias/inicio/fim por
   funcionario em Equipe; funcionario ve a escala em Avisos, banner
   no topo quando o turno esta proximo/comecou (app aberto), sino com
   contador e central `/manager/notifications` (convite aceito para
   dono/gerente, pedido atribuido, escala de hoje com dedupe diario,
   escala atualizada). **Web Push preparado**: service worker
   (`public/sw.js`), manifesto PWA, assinatura do aparelho gravada em
   `push_subscriptions`, envio no servidor com interface pronta —
   **sem chaves VAPID, nada quebra e a tela diz que push esta
   pendente de configuracao**. WhatsApp/SMS automaticos: fase paga.
6. **Alerta anti-distracao**: atribuicao nova abre **overlay em tela
   cheia** na tela do garcom/entregador, som repetido + vibracao ate
   **Aceitar** (indo levar/ocupado) ou **Recusar** (volta para a fila,
   registra quem recusou, reatribui ao proximo e avisa o dono).
   **Tempo limite configuravel** pelo dono (Configuracoes > Operacao,
   padrao 60s): vencendo, reatribui sozinho e quem deixou vencer nao
   recebe o mesmo pedido de novo. Wake Lock + botao de tela cheia do
   turno quando o navegador permite.
7. **Migration 0021** idempotente: telefone/token/escala em
   `tenant_members`, `accept_timeout_seconds`, estado de aceite em
   `orders`, tabelas `notifications`, `push_subscriptions`,
   `customer_profiles` com RLS forcado + grants (sem anon). Codigo
   tolera a ausencia onde razoavel (convite por e-mail e operacao
   antiga seguem; link/escala/avisos/aceite-recusa exigem a 0021).

## Gratuito vs pago

| Recurso | Custo | Estado |
|---|---|---|
| Link de convite + copiar/WhatsApp manual | Gratuito | Pronto |
| Login com Google | Gratuito | Codigo pronto; falta ligar o provedor |
| Conta de cliente / convidado | Gratuito | Pronto |
| Avisos dentro do app + escala + alerta tela cheia | Gratuito | Pronto |
| Web Push (app fechado) | Gratuito (VAPID) | Preparado; faltam chaves + envio criptografado |
| E-mail automatico de convite | SMTP proprio (ex.: Resend, faixa gratuita inicial + dominio) | Desligado, estrutura pronta |
| SMS automatico | Pago por mensagem (ex.: Twilio/Zenvia) | Fora; documentado |
| WhatsApp automatico (API oficial) | Pago + aprovacao Meta | Fora; manual via wa.me pronto |

## Configuracoes pendentes do Dayvidson (apos aprovar push/deploy)

1. Aplicar a **migration 0021** inteira no SQL Editor (idempotente).
2. Decidir o **Confirm email** (recomendado desligar para convidado
   por link; pros/contras acima). Se manter ligado, a conta dele de
   garcom precisa confirmar o e-mail ou reenviar apos o limite cair.
3. **Google (gratuito)**: Google Cloud Console > criar credenciais
   OAuth (Web), redirect URI
   `https://qktujtlbbrzovkqmoytv.supabase.co/auth/v1/callback`;
   Supabase > Authentication > Providers > Google: ligar e colar
   Client ID/Secret. Em Authentication > URL Configuration, Site URL
   `https://katagrowth.pages.dev` e Redirect URLs incluindo
   `https://katagrowth.pages.dev/auth/callback`.
4. **Push (opcional, gratuito)**: gerar par VAPID e configurar
   `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
   `VAPID_SUBJECT` no Cloudflare Pages; o envio criptografado entra
   nessa ativacao (hoje a assinatura ja e gravada e a tela avisa).
5. E-mail/SMS automaticos so quando ele decidir pagar/configurar
   provedor; variaveis ja documentadas no `.env.example`.

## Limites honestos

- Site/PWA **nao bloqueia outros aplicativos** nem fura ligacao; o
  alerta domina o KataGrowth aberto/instalado. Bloqueio total estilo
  iFood exigiria aplicativo nativo.
- Som/vibracao dependem do navegador/aparelho e de interacao previa;
  com a aba fechada, so push (pendente de chaves) avisa.
- Escala simples: um horario por dia, sem virar a meia-noite, sem
  feriado/troca de turno.
- Conta de cliente nao tem historico de pedidos ainda; ela
  pre-preenche e guarda perfil. Pedido continua possivel como
  convidado, sempre.
- Token do convite aparece na URL da tela Equipe logo apos gerar
  (para copiar); no banco fica so o hash. Gerar novo link invalida o
  anterior.

## Testes

- typecheck limpo; build limpo (rotas novas: `/convite/[token]`,
  `/cliente/login`, `/cliente/cadastro`, `/manager/notifications`,
  `/auth/callback`).
- `test:isolation`: **188 passaram, 3 pulados** (live). Novos em
  `convite-contas-alerta.test.ts`: rate limit/confirmacao/Google
  desligado mapeados, token valido/expirado/usado, WhatsApp so com
  telefone valido, envio automatico desligado sem fingir, escala do
  dia/turno, recusa e timeout reatribuem (exclusao na fila justa),
  convidado continua, migration 0021 estatica (RLS, sem anon).
  1 teste antigo atualizado (timeout padrao 60s na configuracao).
- Adaptador Cloudflare em copia `scratch-convite`: exit 0, copia
  apagada (avisos de ownership do tar, sem efeito).
- Smoke local: `/`, login, signup, cliente login/cadastro, convite
  invalido, `/sw.js`, manifesto 200; Equipe/Avisos 307 sem sessao.
- Nao testado ao vivo: Google (provedor desligado), push (sem
  chaves), ativacao real por link (precisa deploy + 0021).

## Roteiro de teste (apos deploy + 0021)

1. Equipe: cadastrar garcom com telefone -> copiar link -> abrir no
   celular -> confirmar dados/criar senha -> cair na tela Garcom.
   Repetir enviando pelo WhatsApp; gerar novo link e confirmar que o
   antigo morre.
2. Login com Google (apos ligar o provedor) com o e-mail convidado.
3. Cardapio: pedir como convidado; criar conta de cliente, pedir de
   novo e ver checkout pre-preenchido; sair da conta.
4. Escala: definir hoje com inicio em ~30 min -> banner + aviso.
5. Alerta: dois garcons disponiveis, pedido pronto -> tela cheia
   apitando; recusar -> vai ao outro; deixar vencer o tempo ->
   reatribui; aceitar -> ocupado, sem novo apito.
6. Avisos: sino com contador, convite aceito aparece para o dono.

## Arquivos

Novos: migration 0021; `src/lib/auth/auth-errors.ts`;
`src/modules/team/{invite,schedule}.ts`;
`src/modules/notifications/{service,push}.ts` + `PushSubscribe`;
`src/components/auth/GoogleButton.tsx`; `src/app/auth/callback/route.ts`;
`src/app/convite/[token]/{page,actions}.tsx/ts`;
`src/app/cliente/{actions.ts,login/page.tsx,cadastro/page.tsx}`;
`src/app/(manager)/manager/notifications/page.tsx`;
`src/modules/menu/components/CustomerAccountBar.tsx`;
`src/modules/team/components/{InviteLinkActions,AssignmentAlert}.tsx`;
`public/{sw.js,manifest.webmanifest,icon.svg}`; teste novo; relatorio.
Alterados: team types/schemas/service/assignment/DeliveryScreen,
team page/actions, waiter actions, settings page/actions, layout do
Manager, roles, manager auth, login/signup page+actions, orders
types/service/OrderCart, MenuBrowser, layout raiz, tenancy types,
`.env.example`, decisoes.md, package.json/lock 0.12.0, 1 teste antigo.
