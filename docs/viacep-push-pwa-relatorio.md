# Sprint ViaCEP + Web Push + PWA instalável — relatório (2026-12-16)

Aprovado pelo Dayvidson em 2026-12-16 08:35 -03 a partir de
`docs/ferramentas-analise-2026-12-16.md`. Construído localmente,
versão **0.17.0**, sem push, sem deploy, sem migration nova
(`push_subscriptions` da 0021 reaproveitada). Aguardando aprovação
dele para subir. Tudo gratuito, sem dependência nova.

## 1. ViaCEP no checkout delivery

- Campo **CEP** com máscara `00000-000` antes do endereço, só no
  delivery. Ao completar 8 dígitos, busca no ViaCEP (grátis, sem
  chave, timeout de 6s) e compõe o campo de endereço existente:
  `Rua X, nº , Bairro, Cidade/UF`, com o cursor já no lugar do
  número — cliente só digita número e complemento. Servidor e
  pedido inalterados (o CEP fica só no aparelho).
- **Nunca trava o pedido:** CEP não encontrado, incompleto, timeout
  ou erro de rede mostram mensagem clara em pt-BR e o preenchimento
  manual continua valendo.
- **Não sobrescreve o cliente:** a busca só preenche se o endereço
  estiver vazio ou for exatamente o texto que a busca anterior
  colocou. Editou na mão, o campo é dele.
- CEP entra no perfil salvo no aparelho e no rascunho do checkout
  (retrocompatível com dados antigos).
- Funções puras em `src/modules/orders/cep.ts`, testes em
  `tests/isolation/viacep.test.ts` (16).

**BrasilAPI CNPJ:** não há tela de cadastro/onboarding de
restaurante com CNPJ no produto hoje (tenant nasce pelo Master).
Fica como próximo passo junto da tela de onboarding — não inventar
tela só para a API.

## 2. Web Push de verdade

Antes era interface preparada que retornava `sent=false` mesmo com
chaves. Agora o envio é real, só com WebCrypto + `fetch`
(compatível com Edge, sem SDK Node, sem dependência nova):

- `src/modules/notifications/webpush.ts`: VAPID (JWT ES256,
  RFC 8292) + criptografia aes128gcm (RFC 8291: ECDH P-256, HKDF,
  AES-128-GCM). Chave privada aceita em raw base64url (formato do
  `web-push generate-vapid-keys`) ou PKCS8.
- `src/modules/notifications/push.ts`: envio por membro, em lote e
  por funções, com contagens reais. Assinatura expirada (404/410)
  é apagada do banco. **Sem as 3 variáveis, nada quebra** e a tela
  de Avisos continua dizendo "pendente de configuração".
- **Eventos que apitam com o app fechado:** pedido novo para as
  funções relevantes (dono/gerente/atendente/cozinha sempre; garçom
  se mesa; entregador se delivery), atribuição aguardando aceite,
  convite aceito para o dono, "chamar atenção" — tudo a partir do
  aviso já existente, sem apito duplicado. Push é best-effort com
  timeout de 2,5s: checkout nunca falha por causa de push.
- No aparelho: botão "Ativar avisos neste aparelho" com permissão
  pedida em contexto, estado inicial refletindo assinatura
  existente e **"Desativar neste aparelho"** funcionando
  (unsubscribe + remoção da linha). Clique na notificação abre a
  tela certa.
- Testes em `tests/isolation/webpush.test.ts` (18), incluindo
  decriptação completa do lado do aparelho e remoção no 410.

### Como ativar (uma vez, gratuito) — segredo nunca no chat

1. Gerar o par VAPID no seu computador:
   `npx web-push generate-vapid-keys`
   (mostra `Public Key` e `Private Key` em base64url).
2. Cloudflare Pages → projeto **katagrowth** → Settings →
   Variables and secrets → Production, adicionar:
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = chave pública (Text);
   - `VAPID_PRIVATE_KEY` = chave privada (**Secret**, colar direto
     do terminal para o painel, nunca mandar no chat/print);
   - `VAPID_SUBJECT` = `mailto:contato@katagrowth.com.br` (Text).
3. Redeploy (Retry deployment) para as variáveis valerem.
4. No celular, abrir Avisos e tocar "Ativar avisos neste aparelho".
   Repetir em cada aparelho da equipe que deve apitar.
5. Se um dia trocar o par de chaves, cada aparelho precisa
   reativar (o app detecta chave antiga e refaz a assinatura).

## 3. PWA instalável

- Ícones PNG reais gerados da marca existente: 192, 512, maskable
  512 e apple-touch 180 (`public/icons/`).
- Manifest completo do painel: KataGrowth, `standalone`,
  `start_url /manager`, tema verde minimalista.
- **Cardápio instalável por restaurante:** manifest dinâmico por
  slug (`/menu/<slug>/manifest.webmanifest`, rota Edge) com nome,
  logo e cor do tenant a partir das visões públicas; tenant
  desconhecido retorna 404, nunca o manifest de outro.
- Service worker seguro: cache só de assets estáticos imutáveis
  (`/_next/static/`, ícones); navegação network-first com página
  offline honesta; **nunca cacheia** `/api/`, `/manager`, `/master`,
  `/menu`, `/pedido`, `/auth`, `/convite`, `/cliente` — nenhum dado
  de pedido ou autenticado fica no aparelho.
- Convite de instalação discreto e dispensável no painel
  ("Instalar aplicativo", dispensa lembrada por 30 dias, some se já
  instalado). No iPhone, instrução "Compartilhar → Adicionar à
  Tela de Início", já que o iOS não tem prompt automático.

## Testes

- typecheck limpo; build limpo (rota nova do manifest no build).
- `test:isolation`: **258 passaram, 3 pulados** (45 novos:
  viacep 16, webpush 18, pwa 11).
- Adaptador Cloudflare em cópia `scratch-pwa`: **exit 0**, cópia
  apagada.
- Smoke local: `/`, login, manifest, `sw.js`, offline e ícone 200.
  O manifest do cardápio retornou 503 local porque a consulta ao
  Supabase a partir desta VM não responde (limitação conhecida do
  ambiente local; em produção a mesma visão pública alimenta o
  cardápio). O 503 é o comportamento honesto desenhado para falha —
  nunca entrega manifest de outro restaurante.

## Limites honestos

- **Push e instalação só se provam no celular dele, em HTTPS,
  depois do deploy e das chaves VAPID.** Nada aqui está declarado
  aprovado antes desse teste.
- iOS: push só funciona com o PWA **instalado** na tela inicial
  (iOS 16.4+) e permissão concedida. Android/Chrome: funciona no
  navegador e instalado. Permissão negada no aparelho = sem apito,
  o alerta global com app aberto continua.
- ViaCEP é gratuito sem limite publicado; uso massivo pode
  bloquear IP. A busca é 1 por checkout, com fallback manual —
  risco baixo. Se um dia bloquear, BrasilAPI é o reserva natural.
- Push aguardado com timeout: no pior caso (serviço de push lento)
  o checkout soma até ~2,5s quando configurado; normalmente é um
  POST rápido em paralelo.
- Offline é só a página honesta + assets: pedido e painel exigem
  internet, como deve ser para dado fresco.

## Roteiro de teste no celular dele (depois de aprovar e subir)

1. Cardápio → delivery → digitar um CEP real de Blumenau: rua,
   bairro e cidade preenchem, cursor no número. Digitar CEP
   inventado: mensagem clara e endereço manual funciona.
2. Painel no Chrome Android: aparece "Instalar aplicativo" →
   instalar → abre como app, sem barra do navegador.
3. Configurar as chaves VAPID (passo a passo acima) e redeploy.
4. Avisos → "Ativar avisos neste aparelho" → permitir.
5. Fechar o app/aba. Fazer um pedido de mesa por outro aparelho:
   a notificação chega com som/vibração; tocar abre Pedidos.
6. Avisos → "Desativar neste aparelho" → novo pedido não apita
   mais neste aparelho.
7. Modo avião com o app instalado: abre a página offline honesta,
   sem dado velho de pedido.

## Correção 2026-12-16 — ícones gerados em runtime (sem binário no repo)

O push para o GitHub usa snapshot UTF-8 e **rejeita arquivos
binários**: os 4 PNGs em `public/icons/` (192, 512, maskable 512 e
apple-touch 180) não subiriam. Correção aplicada antes do push:

- Novo `src/modules/pwa/icon-image.tsx`: desenha a marca (K branco
  com seta de crescimento verde sobre verde-escuro `#14532d`,
  coerente com `public/icon.svg`) em JSX/SVG e devolve PNG via
  `next/og` ImageResponse, com cache imutável de 1 ano. Maskable
  com arte na zona segura.
- Rotas Edge `src/app/icons/icon-192.png/route.tsx`,
  `icon-512.png`, `icon-maskable-512.png` e
  `apple-touch-icon.png` — **mesmas URLs de antes**, então manifest
  do painel, manifest dinâmico do cardápio, layout
  (apple-touch-icon), service worker (precache + ícone do push) e
  prompt de instalação não mudaram de endereço. Cache do SW subiu
  para `katagrowth-v2`.
- `public/icons/` apagada; conferido que **nenhum arquivo binário
  resta no repositório** (só texto: código, SVG, manifest, docs).
- Ícone do cardápio por restaurante continua usando a logo do
  tenant quando existe; os ícones KataGrowth gerados são a base.

Testes da correção: typecheck limpo; build limpo (4 rotas de ícone
no build); `test:isolation` **258 passaram, 3 pulados** (teste do
PWA agora exige rotas runtime e ausência de `public/icons/`);
adaptador Cloudflare em cópia `scratch-icons` **exit 0**, cópia
apagada; smoke local: as 4 rotas retornam 200 `image/png` com
dimensões exatas (192/512/512/180), manifest válido e home 200.
