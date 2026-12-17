# Pacote venda + segurança barata — relatório (2026-12-17, v0.32.0)

Aprovado pelo Dayvidson em 2026-12-17 10:17 -03 ("Monta o pacote
venda+segurança barata"), a partir de
`docs/ferramentas-apis-gratuitas-2026-12-17.md`. **Construído
localmente, sem push/deploy/migration.** Nenhuma conta externa foi
criada: tudo que depende de conta entra por variável de ambiente
opcional — sem a chave, nada quebra e nada é fingido. Os toques dele
estão em `docs/pacote-venda-seguranca-guia.md`.

## 1. SEO que vende

- **Sitemap dinâmico** (`/sitemap.xml`, edge): home + `/menu/<slug>`
  dos cardápios publicados, lidos da visão `public_menu_tenants` com
  anon key. Falha de leitura ou sem configuração = só a home, nunca
  quebra. Nunca URL com token/mesa/query, sem `lastModified`
  inventado.
- **Robots** (`/robots.txt`): público liberado; `/manager`,
  `/master`, `/cliente`, `/convite`, `/pedido`, `/api` e `/auth`
  bloqueados; aponta o sitemap.
- **JSON-LD Restaurant/Menu** no cardápio público, só com dado real:
  nome, URL canônica limpa pelo slug, logo/banner, endereço se
  cadastrado, horários seg..dom válidos, seções/itens com preço exato
  em BRL e disponibilidade real. Sem avaliação inventada, sem
  telefone inventado (WhatsApp cadastrado não vira telefone público).
  Serialização escapada (`</script>` em nome/descrição não quebra).
- **Metadados/OG por restaurante**: título "Nome — Cardápio",
  descrição, canonical, OpenGraph/Twitter com banner ou logo.
  Estado não-encontrado/indisponível com `noindex`.
- **Home** com metadata própria e `metadataBase`; verificação do
  Search Console por `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`
  (opcional, não é segredo).

## 2. Agendar demo (Cal.com)

Botão "Agendar demonstração de 15 min" no hero e na seção contratar,
**somente** se `NEXT_PUBLIC_CAL_URL` estiver configurada com URL
https de `cal.com`/subdomínio (domínio parecido é rejeitado).
Formulário de lead intacto.

## 3. PostHog opcional

Sem SDK novo: `fetch` para `/capture/` só com
`NEXT_PUBLIC_POSTHOG_KEY` (host configurável, padrão US). Eventos
`home_viewed` (uma vez) e `lead_submitted` (só o plano), erros
globais sanitizados (sem query, e-mail ou token; `/pedido/<token>` e
`/convite/<token>` normalizados). `distinct_id` anônimo aleatório em
`sessionStorage`; sem autocapture, sem replay, sem dado pessoal.
Falha de analytics nunca quebra a tela. Sem chave: nenhum evento,
nenhum script.

## 4. Turnstile opcional

Widget só carrega com `NEXT_PUBLIC_TURNSTILE_SITE_KEY`; verificação
no servidor só com `TURNSTILE_SECRET_KEY` (siteverify, timeout 5s,
falha = fechado, token/secret nunca logados). Ligado em: lead da
home, login Manager/Master/cliente, cadastro equipe/cliente, convite
e esqueci-minha-senha. Erro claro: "Confirme que você não é um robô
e tente de novo." Token é de uso único e verificado pela app —
**não** ligar o captcha nativo do Supabase junto (quebraria o
login). Site key e secret precisam ser configuradas juntas.
Esqueci-minha-senha virou rota server-side
(`POST /api/auth/forgot-password`) com resposta genérica sempre (não
revela se o e-mail existe) e origem validada sem open redirect.

## 5. Rate limit

Janela deslizante em memória por isolate (barreira básica honesta; a
regra WAF da Cloudflare é o complemento no guia). Por IP/10 min:
login 20, cadastro/convite 10, esqueci-senha 5, lead 8 (o que já
existia), `POST /api/orders` 60 — generoso por causa do NAT de
restaurante (clientes no mesmo Wi-Fi) — com 429 em pt-BR +
`Retry-After`, idempotência do pedido preservada.

## 6. Segurança de repo

`.github/dependabot.yml` (npm semanal agrupado minor/patch, major
separado, actions), `.github/workflows/gitleaks.yml` (push/PR,
permissões mínimas), `SECURITY.md` curto sem e-mail inventado.
Nenhum segredo em código; `.env.example` atualizado só com nomes.

## Testes

- `npm run typecheck` limpo.
- `npm run build` limpo (rotas `/sitemap.xml` e `/robots.txt` no
  build).
- `npm run test:isolation`: **623 passaram, 3 pulados** (39 novos:
  `pacote-seo.test.ts` 15 + `pacote-seguranca.test.ts` 24; asserções
  estáticas antigas atualizadas só onde o comportamento mudou de
  propósito — título do cardápio e forgot server-side; versão
  0.32.0).
- Adaptador Cloudflare em cópia `scratch-pacote`: **exit 0**, cópia
  apagada.
- Smoke local: `/`, `/sitemap.xml`, `/robots.txt`,
  `/menu/cantina-teste` e `/manager/login` 200. Honesto: o sitemap
  local listou só a home porque a leitura do Supabase a partir desta
  VM é limitada (limitação conhecida) — o desenho tolerante a falha
  funcionou; em produção a lista de cardápios precisa ser conferida
  após o deploy.

## Toques do Dayvidson (guia completo à parte)

Ordem sugerida no guia: Cal.com → HubSpot → Search Console →
PostHog → Turnstile → UptimeRobot → Brevo como SMTP do Supabase →
VAPID → rate limit Cloudflare (só com domínio próprio ativo; não se
aplica ao `.pages.dev`) → Dependabot/gitleaks. Cada item com onde
clicar, o que colar onde (Cloudflare Pages Production; `NEXT_PUBLIC_*`
texto comum + redeploy, secret como Secret nunca no chat), como
testar e o que acontece sem fazer.

Gate: aprovação dele, push/deploy e reteste no aparelho (home,
sitemap com cardápios, lead, login, pedido) antes de declarar
aprovado; contas externas só depois, uma a uma pelo guia.
