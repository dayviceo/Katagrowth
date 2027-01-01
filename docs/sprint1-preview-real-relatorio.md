# Sprint 1 — Preview real (Hoje/Pedidos/Cliente 4 passos) · 2026-12-30

Oficial v0.39.0 (`katagrowth.pages.dev`) **intocado**: nada foi publicado em produção,
nenhuma migration, nenhum dado inventado. Código novo em rotas paralelas `/preview/*`
dentro do app real, reutilizando backend existente. Gate = teste do Dayvidson em 2 aparelhos.

## O que funciona de verdade (backend real, sem simulação)
- **Cliente `/preview/menu/[slug]`**: cardápio real da loja (categorias, foto, preço,
  esgotado), adicionais reais em folha, 4 passos Escolher·Receber·Dados·Pagar com
  portão e motivo visível, mesa por QR (`?mesa=N&qr=TOKEN`, token validado no servidor)
  ou escolha manual com foto da mesa, delivery por zona real com taxa antes do total,
  retirada com endereço real, cupom validado em `/api/coupons/preview` com desconto
  visível, pedido enviado em `POST /api/orders` (servidor recalcula preço/zona/cupom,
  idempotência) e acompanhamento real em `/pedido/[token]`. Recarregar não perde o pedido.
- **Dono `/preview/manager`** (login real, tenant real): Hoje com métricas do dia
  (receita só de concluídos), fila "Precisa de você" mais antigo primeiro com espera
  real e atraso ≥20 min em brasa, **1 toque avança o pedido de verdade** pela mesma
  server action de `/manager/orders` (permissão por papel no servidor, auditoria),
  Pedidos com filtros Novos/Cozinha/Prontos/Entrega/Concluídos e contagens reais.
- Identidade do piloto (papel creme/verde/brasa), claro/escuro pelo aparelho,
  celular coluna única, PC com resumo lateral 384px e pratos em 2 colunas.

## O que segue pendente/simulado (declarado)
- Pix é forma **registrada** (loja confirma recebimento) — QR/copia-e-cola e conectar
  conta/API do banco são Sprint 4. Cartão é na entrega/mesa, sem gateway.
- Pontos salvos do cliente + mapa real, foto de balcão/perfil: Sprint 5.
  Delivery aqui usa zona/bairro real já existente.
- Cozinha/Garçom/Entregas, Dinheiro/CRM/QR/Equipe/Configurações na UX nova: Sprints 2–3
  (telas oficiais atuais seguem funcionando).
- Tema segue o aparelho (sem alternador manual nesta sprint); carrinho não persiste
  entre recarregamentos (pedido enviado persiste).

## Evidência
- `tests/preview/pilot.test.ts`: 4 testes novos (fila/atraso, filtros, portões, total).
- Suíte completa: **717 testes passando, 3 pulados** (57 arquivos). Typecheck limpo.
- `npm run build` passou; rotas `/preview/manager` e `/preview/menu/[domain]` geradas.
- Sem teste ao vivo contra Supabase nesta máquina (egress local conhecido por travar);
  prova definitiva é o teste em 2 aparelhos no preview publicado.

## Como testar em 2 aparelhos
1. Aparelho A (cliente, sem login): abrir `<preview>/preview/menu/cantina-teste`,
   montar pedido com adicional, delivery escolhendo a zona (taxa antes do total),
   cupom se houver, enviar → cai no acompanhamento real.
2. Aparelho B (dono logado): abrir `<preview>/preview/manager` → pedido aparece em
   "Precisa de você"; tocar Aceitar/Preparar/Pronto/Concluir e ver o acompanhamento
   do aparelho A mudar. Recarregar os dois: nada some.
3. Repetir mesa (QR real da mesa trocando `/menu/` por `/preview/menu/` no link) e retirada.

## Deploy preview
**Ainda não publicado**: o push para a branch separada `sprint1-preview` (nunca `main`)
aguarda aprovação do Dayvidson no cartão de permissão (expirou sem resposta em
2026-12-30; nada foi enviado). Com o push aprovado, o Cloudflare Pages gera o
deployment de preview da branch e produção segue na `main`/v0.39.0. Build manual
se precisar: `npx @cloudflare/next-on-pages`, saída `.vercel/output/static`,
mesmas envs de produção. Manifesto de arquivos:
`~/workspace/proactivity/sprint1-preview-paths.bin`.

## Riscos
- Preview usa o **mesmo banco de produção**: pedido de teste é pedido real na Cantina
  Teste (loja de teste) — não testar em loja de cliente.
- Rota `/preview/*` é pública para quem tiver o link (cardápio já é público; dono
  exige login). Não divulgar em prospecção antes da aprovação.
- Backup ainda inativo e isolamento RLS A/B ainda não provado ao vivo: gates
  pré-cliente pagante seguem abertos (Sprint 6).

## Checklist SpaceX (sim/não)
- Oficial v0.39 intocado? **Sim.** Migration? **Não.** Dado inventado? **Não.**
- Cliente 4 passos sobre backend real? **Sim.** Hoje próxima ação real? **Sim.**
- Pedidos com filtros reais? **Sim.** Avançar pedido grava de verdade? **Sim** (mesma action).
- Testes + build verdes? **Sim** (717). Teste em 2 aparelhos feito? **Não** — gate do Dayvidson.
- Pix QR real? **Não** (Sprint 4, declarado). Aprovado? **Não** — aguardando teste dele.

## Correção 2026-12-31 — login caía na produção (vídeo do Dayvidson)
Causa: `validateManagerReturnTo` só aceitava `/manager*`; `/preview/manager`
era descartado e o Google voltava pra `/manager` (produção, estética antiga).
Correções: returnTo aceita `/preview/manager`; middleware no host
`*-preview.katagrowth.pages.dev` redireciona `/`→`/preview/menu/cantina-teste`,
`/manager` e `/manager/orders`→`/preview/manager`, `/menu/*`→`/preview/menu/*`
(produção intocada, testado); selo "Preview Sprint 1" nas duas telas.
720 testes passando, build limpo.
**Passo de painel que pode ser necessário (Supabase):** se o OAuth ainda voltar
pra produção, é allowlist — Authentication → URL Configuration → Redirect URLs
adicionar `https://sprint1-preview.katagrowth.pages.dev/auth/callback`
(e coringa `https://*-preview.katagrowth.pages.dev/auth/callback` se aceito).
Sem isso o Supabase ignora o redirectTo do preview e usa a Site URL de produção.
Não alterado sem gate do Dayvidson.

## Correção 2026-12-31 — Dono idêntico ao piloto (não adaptação parcial)
Dayvidson: "O dono só adaptou as coisas novas do piloto, eu quero ele idêntico
ao que aprovamos do piloto atual." `/preview/manager` agora é o Dono inteiro:
navegação Hoje·Pedidos·Dinheiro·Mais, sino com avisos reais e badge, tema
claro/escuro com alternador, celular + PC com detalhe lateral 384px.
Host preview: TODA rota antiga /manager/* cai na tela equivalente do Dono novo
(produção intocada, testado), preservando saved/error.

### Inventário tela a tela (idêntico ao piloto? real?)
| Tela | Piloto | Backend real | Pendência declarada |
|---|---|---|---|
| Hoje próxima ação + métricas | Sim | Sim (pedidos reais, 1 toque avança) | gráfico por hora do piloto não portado |
| Pedidos filtros + detalhe | Sim | Sim | detalhe sem telefone/endereço (não vem na query) |
| Dinheiro Hoje/Caixa/Contas/Custos | Sim | Sim (lançamentos, meta, CMV, export) | caixa livre = mês, não saldo histórico |
| Clientes/CRM + cupons | Sim | Sim (mascarado, sumidos, cupom CRUD) | WhatsApp individual abre conversa, não envia sozinho |
| Cardápio admin | Sim | Sim (pausar reflete no cliente, margem, arquivar, foto criar) | adicionais/montagem e foto na edição ficam no oficial |
| QR Codes | Sim | Sim (QR real cardápio/mesa, baixar SVG, foto mesa) | QR geral "não registrado" selado; áreas só exibição |
| Equipe | Sim | Sim (convite real, papéis, dono protegido) | permissão fina não existe — selo na tela |
| Configurações | Sim | Sim (horários, pausa, zonas, operação) | banco/Pix QR e plano cobrança: selo "ainda não conectado" |
| Avisos (sino) | Sim | Sim (notificações reais) | marcar lido fica no oficial |
| Conta | Sim | Sim (papel, loja, sair) | nome/valor do plano no oficial |
| Tema claro/escuro | Sim | Sim (alternador grava no aparelho) | — |
| PC folha lateral | Sim | Sim (detalhe pedido 384px) | — |

721 testes passando, 3 pulados; build limpo; sem migration; produção intocada.
Gate: teste do Dayvidson lado a lado com o piloto. Não aprovado.

## Correção 2026-12-31 23:41 — ERR_TOO_MANY_REDIRECTS (print do Dayvidson)
Causa reproduzida com curl: middleware do host preview redirecionava TODA rota
/manager/* (incl. /manager/login) pra /preview/manager; a guarda de auth
devolvia pra /manager/login — loop infinito logado/deslogado.
Correção na regra compartilhada (src/modules/preview/host.ts): rotas de auth
(login/signup/suspended, /auth/*), downloads (finance/export|print), /api e
/preview nunca são redirecionadas; redirect em massa de rota desconhecida
removido (só telas conhecidas mapeiam). Testes de cadeia: destino nunca
redireciona de novo; deslogado termina no login em 2 saltos. 725 testes
passando, build limpo, produção intocada. Não aprovado — reteste dele.
