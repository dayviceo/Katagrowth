# Guia dos seus toques — pacote venda + segurança (tudo gratuito)

Dayvidson, este guia é a parte que **só você pode fazer**: criar as contas
gratuitas e colar as chaves nos lugares certos. O código já está pronto
para cada item e **tudo é opcional**: sem a chave, o recurso fica desligado
e o site funciona normal. Faça na ordem abaixo, um item por vez, no seu
ritmo — não precisa fazer tudo no mesmo dia.

Limites citados vêm do relatório `docs/ferramentas-apis-gratuitas-2026-12-17.md`
(fontes oficiais verificadas em 2026-12-17). Se uma tela mostrar algo
diferente do guia, vale o que a tela mostra — me mande print (sem chave
visível) que eu ajusto.

## Regras de ouro (valem para todos os itens)

1. **Segredo nunca vai no chat.** Chave secreta você copia do site onde
   criou e cola direto no Cloudflare/Supabase. Nem para mim, nem em print.
2. **Onde colam as variáveis do site:** Cloudflare → **Workers & Pages** →
   projeto do KataGrowth → **Settings** → **Environment variables** →
   **Production** → **Add variable**.
   - Nome começando com `NEXT_PUBLIC_` = valor **público**, cole como texto
     comum (Variable).
   - Nome sem `NEXT_PUBLIC_` (ex.: `TURNSTILE_SECRET_KEY`,
     `VAPID_PRIVATE_KEY`) = **segredo**, marque a opção de criptografar
     (**Secret/Encrypt**) ao colar.
3. **Depois de colar variável nova, precisa de um novo deploy** para valer
   (variável pública entra no build do site). Jeito simples: me avisar
   "colei a chave do item X" que eu subo o deploy; ou, no Cloudflare,
   **Deployments** → último deploy → **Retry deployment**.
4. **Nada aqui pede cartão.** Se alguma tela pedir cartão para o plano
   gratuito, pare e me avise — você entrou no caminho errado.

**Ordem sugerida:** 1 Cal.com → 2 HubSpot → 3 Search Console → 4 PostHog →
5 Turnstile → 6 UptimeRobot → 7 Brevo como SMTP do Supabase → 8 VAPID →
9 Rate limit Cloudflare → 10 Dependabot/gitleaks. Os itens 1–3 atacam
venda direto; 4–6 medem e protegem; 7–10 fecham buracos conhecidos.

---

## 1. Cal.com — botão "agendar demo de 15 min"

Plano gratuito: 1 usuário, reuniões ilimitadas (relatório 17/12).

**Onde clicar**

1. Entre em **cal.com** → **Get started / Sign up** → crie a conta com seu
   Google (o mesmo do KataGrowth, para não espalhar conta).
2. No primeiro acesso ele pede um nome de usuário — esse nome vira o
   endereço público (ex.: `cal.com/dayvidson`). Escolha algo curto e
   profissional.
3. **Event Types** → **New** → crie o evento:
   - Título: `Demo KataGrowth — 15 min`
   - Duração: **15 minutos**
   - Descrição curta: o que você mostra na demo (cardápio, pedido na mesa
     por QR, cozinha) — sem prometer o que ainda não existe.
   - Local: **Google Meet** (ele gera o link sozinho) ou telefone/WhatsApp,
     o que você preferir para falar com dono de restaurante.
4. Em **Availability** (disponibilidade), deixe só os horários em que você
   realmente pode parar para uma demo — lembre dos horários de iFood/fim
   de semana. Fuso: **America/Sao_Paulo**.
5. Abra o evento criado e copie o **link público** (formato
   `https://cal.com/seu-usuario/demo-15min`).

**O que colar onde**

- Cloudflare Pages → Production → `NEXT_PUBLIC_CAL_URL` = o link copiado
  (texto comum, é público). Depois, novo deploy (regra 3).

**Como testar**

- Abra a home do KataGrowth: o botão de agendar demo deve aparecer.
- Clique, agende um horário de teste com outro e-mail seu e confira se
  chegou o convite no seu e-mail/Google Agenda. Depois cancele o teste
  pelo link do e-mail.

**Se não fizer:** a home segue sem botão de agendamento; quem tiver
interesse só deixa o lead no formulário e você chama no WhatsApp na mão.

---

## 2. HubSpot Free CRM — pipeline de leads

Plano gratuito: 2 usuários, 1.000 contatos, sem expiração (relatório 17/12).

**Onde clicar**

1. Entre em **hubspot.com** → **Get started free / Começar grátis** → crie
   a conta com seu Google. Se ele tentar vender plano pago no caminho,
   procure o "continuar no gratuito" — não precisa de cartão.
2. Vá em **CRM → Deals** (Negócios). O HubSpot já cria um pipeline padrão;
   clique no ícone de engrenagem/lápis do pipeline (**Edit stages** /
   editar estágios) e deixe os estágios assim, nesta ordem:
   1. **Novo lead** — acabou de chegar, ninguém falou ainda
   2. **Contato feito** — você já chamou no WhatsApp/ligou
   3. **Demo agendada** — tem horário marcado (Cal.com)
   4. **Demo feita** — viu o sistema, decidindo
   5. **Piloto** — restaurante testando de verdade
   6. **Pagante** — assinou Start/Grow/Pro
   7. **Perdido** — não fechou (anote o motivo no cartão: preço, timing,
      já tem sistema etc. — isso vale ouro depois)
3. Apague estágios padrão que sobrarem e não forem esses.

**Como usar no dia a dia (copiar o lead do Master)**

- O lead chega primeiro no **Master** do KataGrowth (formulário da home) —
  ele continua sendo a fonte oficial, não apague de lá.
- Ao ver um lead novo: no HubSpot, **CRM → Contacts → Create contact** com
  nome, restaurante, WhatsApp e e-mail que ele deixou; depois crie um
  **Deal** com o nome do restaurante no estágio **Novo lead**.
- Cada vez que andar uma casa (chamou, agendou, fez demo), arraste o
  cartão para o estágio certo e anote a próxima ação com data (ex.:
  "chamar quinta 15h"). É isso que impede lead de esfriar esquecido.

**Como testar**

- Crie um contato/deal de teste ("Restaurante Teste") e arraste pelos
  estágios. Depois apague o teste.

**Se não fizer:** os leads continuam chegando no Master, mas sem pipeline
você depende da memória para saber quem já chamou, quem fez demo e quem
precisa de retorno — é onde lead morre.

---

## 3. Google Search Console — cardápio achável no Google

**Onde clicar**

1. Entre em **search.google.com/search-console** com seu Google →
   **Adicionar propriedade** → escolha **Prefixo do URL** (URL prefix) →
   digite `https://katagrowth.pages.dev/` → **Continuar**.
2. **Verificação:** como o endereço `.pages.dev` não é um domínio seu, a
   verificação por DNS **não funciona** aqui. Escolha o método **Tag HTML**
   (HTML tag): o Google mostra um código `<meta name="google-site-verification" ...>`.
   - Copie só o valor de `content="..."` (ele **não é segredo**) e cole no
     Cloudflare Pages → Settings → Variables and secrets → Production como
     `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` (texto comum), depois redeploy.
   - Só depois do deploy no ar, volte e clique em **Verificar**.
   - Quando o domínio próprio (`katagrowth.com.br`) estiver ativo, vale
     criar a propriedade dele também — aí a verificação por DNS passa a
     ser possível.
3. **Enviar o sitemap:** no menu esquerdo, **Sitemaps** → no campo, digite
   `sitemap.xml` → **Enviar**. O status deve virar "Sucesso" (pode levar
   algumas horas).
4. **Conferir indexação:** **Inspeção de URL** (barra de busca no topo) →
   cole a home (`https://katagrowth.pages.dev/`) e depois o endereço
   público de um cardápio (copie o link do cardápio da Cantina Teste no
   Manager). Se disser "URL está no Google", está indexado. Se disser que
   não está, clique em **Solicitar indexação** — uma vez por página basta,
   clicar de novo não acelera.
   - **Nunca** peça indexação de página com código secreto no endereço
     (acompanhar pedido `/pedido/...`, convite `/convite/...`, QR de mesa).
     O sitemap já só lista páginas públicas; essa regra é para você não
     colar link errado na inspeção.

**Como testar**

- Dias depois, pesquise no Google `site:katagrowth.pages.dev` e veja se a
  home e o cardápio aparecem. Indexação não é instantânea — o Search
  Console mostra o andamento em **Páginas**.

**Se não fizer:** o Google pode indexar do mesmo jeito, mas você fica sem
relatório (o que as pessoas buscam, o que deu erro) e sem poder pedir
indexação do cardápio de um cliente — que é argumento de venda para o
restaurante ("seu cardápio achável no Google").

---

## 4. PostHog — medir o funil da home (e erro em produção)

Plano gratuito: 1 milhão de eventos/mês, 1 projeto, retenção de 1 ano,
sem cartão; o que passar do limite é descartado, não cobrado (relatório
17/12).

**Onde clicar**

1. Entre em **posthog.com** → **Get started free** → crie a conta.
2. Na criação, ele pergunta a **região**: **US** ou **EU**. Qualquer uma
   serve; o que importa é lembrar qual escolheu, porque o endereço
   (`HOST`) muda: US = `https://us.i.posthog.com`,
   EU = `https://eu.i.posthog.com`. Chave de uma região não funciona na
   outra.
3. Crie o projeto com nome **KataGrowth**. No painel do projeto, em
   **Settings → Project → Project API key**, copie a chave que começa com
   `phc_`. Ela é **pública por desenho** (vai no navegador de todo
   visitante) — mesmo assim, cole direto no Cloudflare, sem passar pelo
   chat, por hábito.

**O que colar onde (Cloudflare Pages → Production, texto comum)**

- `NEXT_PUBLIC_POSTHOG_KEY` = a chave `phc_...`
- `NEXT_PUBLIC_POSTHOG_HOST` = o endereço da sua região (acima)

Depois, novo deploy (regra 3).

**Privacidade / LGPD — o que a app envia e o que não envia**

- **Envia:** eventos de navegação e funil da parte pública (viu a home,
  clicou em planos, enviou lead, clicou em agendar demo) e erros da
  página — para saber onde o dono de restaurante trava.
- **Não envia:** nome, telefone ou endereço de cliente final, conteúdo de
  pedido, senha, código de mesa/convite nem dado de dentro do Manager.
- **Gravação de sessão (session replay): deixe desligada** por enquanto
  (no PostHog: **Settings → Project → Session replay**). Se um dia ligar,
  só com máscara total de texto/campos e nunca em tela com dado de
  cliente. Heatmap/replay sem máscara é o risco LGPD aqui — sem replay,
  o funil já entrega o que importa.

**Como testar**

- Depois do deploy, abra a home no celular, clique nos planos e no botão
  de demo. No PostHog, **Activity / Live events** deve mostrar os eventos
  chegando em poucos minutos.
- **Confira com os próprios olhos:** se aparecer qualquer dado pessoal de
  cliente nos eventos, desligue (apague as duas variáveis no Cloudflare e
  redeploy) e me avise na hora.

**Se não fizer:** o site funciona igual, mas você vende no escuro — não
sabe quantos veem os planos, quantos clicam na demo nem onde desistem.

---

## 5. Cloudflare Turnstile — anti-robô nos formulários

Plano gratuito: verificações ilimitadas, até 20 widgets (relatório 17/12).
É o captcha invisível da Cloudflare — quase nunca pede clique ao usuário.

**Onde clicar**

1. Entre no **dash.cloudflare.com** (mesma conta do Pages) → menu esquerdo
   **Turnstile** → **Add widget**.
2. Nome: `KataGrowth`. Em **Hostname management / Domains**, adicione:
   - `katagrowth.pages.dev`
   - o domínio próprio futuro (ex.: `katagrowth.com.br`) — pode adicionar
     já, mesmo antes de ele estar ativo, para não quebrar quando trocar.
3. Modo: **Managed** (recomendado). Salve.
4. A tela mostra duas chaves: **Site Key** (pública) e **Secret Key**
   (segredo).

**O que colar onde (Cloudflare Pages → Production)**

- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = Site Key (texto comum)
- `TURNSTILE_SECRET_KEY` = Secret Key (**Secret/criptografado**, nunca no
  chat)

Depois, novo deploy (regra 3).

> ⚠️ **AVISO IMPORTANTE — não ligue o captcha nativo do Supabase junto.**
> No Supabase existe uma opção de captcha no Auth (Authentication →
> Settings/Bot protection). **Deixe desligada.** O token do Turnstile é de
> **uso único** e a app já verifica ele no servidor; se o Supabase tentar
> verificar o mesmo token de novo, a segunda verificação falha e
> **login/cadastro quebram** para todo mundo.

**Como testar**

- Depois do deploy, abra a tela de cadastro/login e o formulário de lead
  da home: deve aparecer a caixinha discreta do Turnstile ("Verificação
  de segurança") e o envio deve funcionar normal com seus dados de teste.
- Se o envio travar com erro de verificação, apague as duas variáveis,
  redeploy (volta ao normal sem captcha) e me avise.

**Se não fizer:** formulários funcionam sem anti-robô — risco de cadastro
e lead falsos de robô conforme o site ficar conhecido.

---

## 6. UptimeRobot — saber que caiu antes do cliente

Plano gratuito: 50 monitores, verificação a cada 5 minutos (relatório
17/12; reconfirme o termo de uso comercial na tela de cadastro).

**Onde clicar**

1. Entre em **uptimerobot.com** → crie a conta gratuita com seu e-mail.
2. **Add New Monitor** para cada um destes (tipo **HTTP(s)**):
   - **Home:** `https://katagrowth.pages.dev/`
   - **Cardápio:** o link público do cardápio da Cantina Teste (copie do
     Manager — é o endereço `/menu/...` dela)
   - **Login:** `https://katagrowth.pages.dev/manager/login`
3. Intervalo: **5 minutos** (é o do plano gratuito). Em **Alert contacts**,
   deixe seu e-mail marcado para receber o aviso de queda e de volta.

**Como testar**

- Os 3 monitores devem ficar verdes ("Up") em poucos minutos. Para provar
  o alerta, crie um 4º monitor temporário apontando para um endereço
  errado de propósito (ex.: `https://katagrowth.pages.dev/pagina-que-nao-existe`),
  espere o e-mail de queda chegar e apague esse monitor de teste.

**Se não fizer:** você só descobre que o site caiu quando um restaurante
reclamar — no meio do serviço dele.

---

## 7. Brevo como SMTP do Supabase Auth — e-mail de convite/reset sem teto baixo

Hoje o e-mail embutido do Supabase tem teto baixo (o relatório 17/12
aponta 2 e-mails/hora no projeto — reconfirme no seu dashboard). Você já
tem conta Brevo funcionando (convite da Fábia provou). Agora é ligar o
Brevo também como **remetente dos e-mails do Supabase** (convite de
equipe, recuperar senha, confirmação).

Plano gratuito do Brevo: 300 envios/dia no total (relatório 17/12) — esse
teto é **compartilhado** entre convite automático da app e e-mails do
Supabase. Para piloto, sobra.

**Onde clicar — parte 1: gerar a chave SMTP no Brevo**

1. Entre no **Brevo** → menu **SMTP & API** (em Configurações/Settings) →
   aba **SMTP**.
2. Anote o **login** mostrado nessa tela (geralmente o e-mail da conta
   Brevo) e o servidor: `smtp-relay.brevo.com`, porta **587**.
3. Clique em **Generate a new SMTP key** e copie a chave gerada.
   - ⚠️ Essa chave SMTP é **diferente** da chave de API (`BREVO_API_KEY`)
     que já está no Cloudflare. São duas chaves, cada uma no seu lugar —
     não troque uma pela outra.
   - A chave SMTP aparece uma vez: copie e cole direto no Supabase (parte
     2), sem passar pelo chat.

**Onde clicar — parte 2: ligar no Supabase**

4. Entre no **Supabase** → projeto do KataGrowth → **Authentication** →
   **Emails** (ou **SMTP Settings**) → ligue **Enable custom SMTP**.
5. Preencha:
   - **Host:** `smtp-relay.brevo.com`
   - **Port:** `587`
   - **Username:** o login do Brevo (passo 2)
   - **Password:** a chave SMTP gerada (passo 3)
   - **Sender email:** o remetente **já verificado** no Brevo (o mesmo do
     `EMAIL_FROM` que funciona hoje)
   - **Sender name:** `KataGrowth`
6. Salve.
7. **Subir o limite de e-mail:** ainda em **Authentication → Rate limits**,
   aumente o limite de e-mails por hora (sugestão inicial: algo como
   30/hora — cobre um dia de convites sem abrir a porteira para abuso).
   Sem esse passo, o teto baixo continua mesmo com SMTP próprio.

**Como testar (os dois fluxos)**

- **Recuperar senha:** na tela de login, "Esqueci minha senha" com seu
  e-mail → o e-mail deve chegar vindo do remetente KataGrowth/Brevo e o
  link deve abrir a tela de nova senha.
- **Convite:** no Manager → Equipe, convide um e-mail seu de teste → o
  convite deve chegar e o link deve ativar o acesso.
- Se não chegar: confira spam, depois no Brevo em **Logs/Transactional**
  se o envio saiu; erro de autenticação ali geralmente é login/chave SMTP
  trocados.

**Se não fizer:** convite e recuperação de senha continuam sujeitos ao
teto baixo do e-mail embutido — num dia de vários convites, e-mail some
sem erro claro (foi o tipo de trava que já apareceu nos testes).

---

## 8. VAPID — ligar o push com o app fechado

O código do Web Push já existe; falta só o par de chaves no Cloudflare.
Não é conta em site nenhum: é uma chave gerada uma única vez.

**Onde gerar (no PC, nunca em site aleatório)**

1. No PC com Node instalado, rode no terminal:
   `npx web-push generate-vapid-keys`
2. Ele imprime **Public Key** e **Private Key**. A privada é segredo de
   verdade: quem tem ela manda notificação em nome do KataGrowth.
   **Nunca cole a privada no chat, em print ou em arquivo do projeto.**
   Se não tiver PC/Node à mão, me avise que eu gero aqui e te passo só o
   caminho de colar — a privada não transita pelo chat de qualquer forma;
   nesse caso combinamos o jeito seguro antes.

**O que colar onde (Cloudflare Pages → Production)**

- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = Public Key (texto comum)
- `VAPID_PRIVATE_KEY` = Private Key (**Secret/criptografado**)
- `VAPID_SUBJECT` = `mailto:` + seu e-mail de contato
  (ex.: `mailto:seu-email@exemplo.com` — é o contato do remetente do push)

Depois, novo deploy (regra 3).

**Como testar**

1. No celular, abra o KataGrowth, **instale o app** (Adicionar à tela
   inicial — no iPhone o push só funciona com o app instalado) e ative os
   avisos na tela de Avisos/Notificações, aceitando a permissão.
2. **Feche o app de verdade** (tire dos recentes).
3. Faça um pedido de teste no cardápio da Cantina Teste (mesa ou delivery).
4. O celular deve apitar com a notificação de pedido novo mesmo com o app
   fechado. Se só apitar com o app aberto, o push ainda não ligou — me
   avise com o modelo do celular e o navegador usado.

**Se não fizer:** o alerta de pedido novo só funciona com a tela aberta;
com o celular no bolso, pedido pode esperar sem ninguém ver.

---

## 9. Rate limit no Cloudflare — 1 regra gratuita contra abuso

Plano gratuito: **1 regra** de rate limit, por IP, janela de 10 segundos,
ação Block (relatório 17/12).

> ⚠️ **Pré-requisito honesto:** regra de rate limit só existe em **domínio
> próprio ligado na sua conta Cloudflare** (ex.: `katagrowth.com.br`).
> No endereço `katagrowth.pages.dev` **não dá para aplicar** — ele é
> domínio da Cloudflare, não seu. Enquanto o site viver só no
> `.pages.dev`, **pule este item** e faça quando o domínio próprio
> estiver ativo apontando para o Pages. O Turnstile (item 5) e as
> proteções da app seguram o enquanto isso.

**Onde clicar (quando o domínio próprio estiver ativo)**

1. Cloudflare → domínio `katagrowth.com.br` → **Security** → **WAF** →
   aba **Rate limiting rules** → **Create rule**.
2. Nome: `Proteger pedidos e lead`.
3. Condição (**When incoming requests match**): caminho da URL
   (**URI Path**) **contains** `/api/orders` **OR** `/api/auth/forgot-password`.
   O formulário de lead da home não tem rota própria (envia para a própria
   home) — ele já tem limite e Turnstile dentro da app, então não entra
   nesta regra para não bloquear a navegação normal da home.
4. Limite (sugestão inicial, para ajustar com uso real): **60 requisições
   em 10 segundos por IP** → ação **Block** pelo menor tempo que a tela
   permitir.
   - Por que tão alto? **NAT de restaurante:** todos os clientes no Wi-Fi
     do restaurante saem pelo **mesmo IP** — numa sexta à noite, dezenas
     de mesas pedindo ao mesmo tempo parecem "um IP só". Limite baixo
     bloquearia pedido de verdade. Esta regra é contra robô martelando,
     não contra restaurante cheio.

**Como testar**

- Depois de salvar, faça pedidos de teste normais pelo cardápio (mesa e
  delivery) e envie um lead de teste: tudo tem que passar. Se algum
  pedido legítimo for bloqueado, suba o limite ou desligue a regra e me
  avise — pedido real nunca pode ser a vítima da proteção.

**Se não fizer:** sem essa camada, um robô pode martelar a criação de
pedidos/lead até o limite da infraestrutura gratuita; a app continua
validando cada pedido, mas o abuso consome cota.

---

## 10. Dependabot + gitleaks — ativar os alertas no GitHub

Os arquivos já vão no repositório (`.github/dependabot.yml` e
`.github/workflows/gitleaks.yml`): o Dependabot passa a abrir PR semanal
agrupado de atualizações e o gitleaks varre cada push/PR atrás de segredo
commitado por engano. Falta ligar os **alertas** na tela do GitHub
(repositório público `dayviceo/Katagrowth`).

**Onde clicar**

1. GitHub → repositório **Katagrowth** → **Settings** → **Code security**
   (no menu esquerdo, seção Security).
2. Ligue, onde aparecer como gratuito:
   - **Dependabot alerts** (avisa de dependência com vulnerabilidade
     conhecida)
   - **Dependabot security updates** (abre PR de correção sozinho)
   - **Secret scanning** e **Push protection** (barra commit com chave
     conhecida antes de subir) — se a tela mostrar como recurso pago,
     não assine nada; o gitleaks já cobre a varredura.
3. Confira a aba **Actions**: a execução **Gitleaks** do último push deve
   estar verde. Se ficar vermelha, **não ignore**: pode ser segredo
   vazado — me avise antes de qualquer coisa (segredo vazado se resolve
   trocando a chave no provedor, não só apagando do código).
4. Confira a aba **Security**: alertas do Dependabot aparecem ali. PR de
   atualização você não precisa aprovar sozinho — me chama que eu reviso
   e rodo os testes antes de subir.

**Como testar**

- Depois do próximo push, a aba **Actions** mostra o Gitleaks rodando e
  verde; na semana seguinte, o primeiro PR do Dependabot aparece na aba
  **Pull requests** (ou nenhum, se estiver tudo atualizado — também é
  sinal de que funciona).

**Se não fizer:** os arquivos sozinhos já ligam as atualizações semanais e
a varredura de segredos; sem os alertas da tela, vulnerabilidade conhecida
em dependência pode passar despercebida até o PR semanal.

---

## Checklist final (marque conforme fizer)

- [ ] 1. Cal.com: evento demo 15 min criado, `NEXT_PUBLIC_CAL_URL` colada, deploy feito, agendamento de teste recebido
- [ ] 2. HubSpot: pipeline com os 7 estágios, primeiro lead copiado do Master
- [ ] 3. Search Console: propriedade verificada, `sitemap.xml` enviado, home/cardápio conferidos na inspeção
- [ ] 4. PostHog: projeto criado, 2 variáveis coladas, deploy feito, eventos ao vivo conferidos sem dado pessoal, replay desligado
- [ ] 5. Turnstile: widget criado, site key + secret colados, deploy feito, formulários testados, captcha do Supabase **desligado**
- [ ] 6. UptimeRobot: 3 monitores verdes, alerta de e-mail provado com monitor de teste
- [ ] 7. Brevo SMTP no Supabase: chave SMTP própria gerada, custom SMTP ligado, rate limit de e-mail subido, reset + convite testados
- [ ] 8. VAPID: par gerado, 3 variáveis coladas (privada como Secret), push testado com app fechado
- [ ] 9. Rate limit: só com domínio próprio ativo; regra criada e pedido/lead de teste passando
- [ ] 10. GitHub: Dependabot alerts/security updates ligados, Gitleaks verde na aba Actions

Travou em qualquer tela? Print **sem chave visível** + em qual passo
parou, que eu destravo. E lembre: colou variável nova no Cloudflare, me
avisa para subir o deploy — sem deploy, a chave não entra no site.
