# Sprint 1 — Estabilidade P0 (2026-12-16)

Base: `docs/analise-video-teste-2026-12-16.md` (P0-1, P0-2, P0-3).
Aprovado pelo Dayvidson em 2026-12-16 08:53 -03. Versão **0.18.0**,
construído localmente, **sem push/deploy/migration**, aguardando
aprovação. Sem dependência nova, sem Realtime (depois do primeiro
cliente), gratuito apenas. Fluxos provados preservados: alerta global,
atribuição automática, acompanhamento, avaliação, troca de modo.

## 1. Telas de recuperação (error boundaries)

Antes: nenhum `error.tsx` — qualquer exceção virava a tela padrão do
Next em inglês, sem saída ("Application error: a client-side
exception" do vídeo).

Agora, em pt-BR minimalista, com "Tentar de novo" (recarrega só o
trecho) e voltar conforme a área:

- `src/app/error.tsx` + `global-error.tsx` (última rede, html/body
  próprios) — voltar ao início.
- `src/app/(manager)/error.tsx` — voltar ao painel.
- `src/app/menu/[domain]/error.tsx` — voltar ao cardápio do restaurante.
- `src/app/pedido/[token]/error.tsx` — voltar ao cardápio salvo no
  aparelho ou ao início.
- Componente compartilhado `src/components/ErrorScreen.tsx`: explica
  sem jargão, registra o erro no console com `digest` e mostra um
  código discreto para suporte. Falha transitória de polling não
  derruba tela: vira backoff e nova tentativa (ver §3).

## 2. Sessão que se explica

Antes: `getCurrentManager()` retornava null para três causas
diferentes e tudo virava "Este e-mail ainda não está vinculado a
nenhum restaurante", sem dizer qual e-mail estava logado e sem voltar
à tela de origem — o beco do vídeo na Cozinha.

Agora `getManagerSessionState()` separa os estados, e cada um tem
mensagem e saída próprias:

| Estado | O que a pessoa vê |
|---|---|
| Sem sessão | "Sua sessão terminou" + login que **volta à tela de origem** |
| Logado sem vínculo | Mostra **qual e-mail está logado**, explica que ele não está na equipe de nenhum restaurante, botão **Trocar de conta** |
| Falha transitória (rede/banco) | "Instabilidade momentânea" + **Tentar de novo** — nunca expulsa como "sem vínculo" |
| Restaurante suspenso | Página própria de suspensão (como antes) |
| Configuração ausente | Mensagem sem jargão de variáveis de ambiente |

- Erro de consulta (membros/tenant/perfil/auth) = transitório, nunca
  "sem vínculo". Falha ao ativar convite pendente também é transitória
  (o convite pode existir; afirmar o contrário seria repetir o P0-3).
- `returnTo` validado no servidor (só caminho interno `/manager...`;
  rejeita externo, `//`, barra invertida, login/signup/suspended) e
  preservado no formulário, no Google e no callback.
- Cabeçalho do painel mostra o e-mail da conta atual de forma
  discreta (sidebar e móvel) — com várias contas Google, ele sabe com
  qual está.
- `getCurrentManager()` mantém compatibilidade para todos os
  chamadores existentes.

## 3. Polling leve contra o Erro 1102

Antes: alerta global a cada 8s com sessão completa (4 consultas) +
verificação/escrita de expiração + consulta de pedidos, em **toda**
aba; Pedidos/Cozinha/Garçom/Entregas recarregando a página inteira
(SSR com até 100 pedidos + itens) a cada 8–10s, inclusive com a aba
oculta. Com janela dividida, estourava o limite de CPU do Worker
gratuito de forma intermitente.

Agora:

- **Sessão enxuta no polling** (`getPollingMember`): autenticação + 1
  consulta de membro. Tenant só do vínculo, vínculo ativo exigido,
  isolamento preservado. Não ativa convite nem checa suspensão (a
  página/layout já faz).
- **Endpoint de versão** `/api/manager/orders-version`: 1 consulta
  enxuta dos pedidos abertos → assinatura (id|status|atualizado|
  atribuído|estado|prazo vencido). Pedidos/Cozinha/Garçom/Entregas só
  recarregam a página **quando a assinatura muda**; se o refresh não
  pousar (ex.: 1102), tenta de novo em 16s em vez de martelar.
- **Expiração de atribuição só com vencida na própria consulta** —
  zero escrita em estado estável.
- **Aba oculta pausa** e volta com consulta imediata; **backoff**
  8s→16s→30s em erro, zerando no sucesso. Acompanhamento do cliente
  idem, e para no status final.
- **Lista focada**: abertos até 50 + fechados recentes até 20 (antes:
  100 misturados + itens); filtrado por status até 40.
- Falha transitória no alerta retorna 503 (cliente espera) em vez de
  lista vazia que apagaria o alerta.

### Consultas por minuto por aba (contagem de código, aba visível, sem mudanças)

| Aba | Antes | Depois |
|---|---|---|
| Qualquer aba do painel (alerta) | ≥45 consultas/min + escrita potencial | 22,5/min, zero escrita |
| Pedidos | ≥93 consultas/min, 6 páginas SSR completas/min | 45 consultas/min leves, **0 SSR/min** (1 refresh por mudança real) |
| Cozinha/Garçom/Entregas | ~112 consultas/min, 7,5 SSR/min | 45 consultas/min leves, **0 SSR/min** |
| Aba oculta | continuava consultando | **0/min**; consulta imediata ao voltar |
| Em erro/1102 | martelava a cada 8s | backoff até 30s (máx. 2 req/min por poller) |

Honesto: o número de requisições leves em Pedidos sobe um pouco
(versão a cada 8s vs refresh a cada 10s), mas cada requisição vira
JSON enxuto em vez de página inteira — é o custo de CPU por
requisição, que estourava o limite, que despenca. CPU ao vivo não foi
medida (sem deploy): **não declarar 1102 resolvido sem o teste com
várias abas no aparelho dele**.

Ressalva: a assinatura cobre pedidos abertos; mudança só em pedido já
fechado (ex.: avaliação) aparece na próxima mudança ou navegação.
Concluir/cancelar muda a assinatura. Prazo de aceite vencendo também.

## Critérios de pronto — teste ao vivo dele (após deploy aprovado)

1. **Várias abas + janela dividida**: abrir Pedidos, Cozinha, Garçom e
   Financeiro ao mesmo tempo, navegar entre elas e fazer 2 pedidos —
   nenhum Erro 1102, nenhuma tela de exceção, alerta furando qualquer
   aba, listas atualizando sozinhas quando algo muda.
2. **Duas contas Google**: entrar com a conta sem vínculo — a tela diz
   qual e-mail é e oferece trocar de conta; trocar para a conta do
   restaurante e cair de volta na tela onde estava (ex.: Cozinha).
3. **Erro forçado**: desligar a rede no meio da operação e agir —
   mensagem de instabilidade com tentar de novo, sem expulsão para
   "sem vínculo"; religar e continuar de onde parou.
4. **E-mail visível**: conferir no cabeçalho do painel com qual conta
   está logado.

## Testes

- `npm run typecheck`: limpo.
- `npm run test:isolation`: **298 passaram, 3 pulados** — 40 novos
  (`estabilidade-sessao` 23: estados distintos, transitório nunca vira
  sem-vínculo, returnTo validado, error boundaries presentes;
  `estabilidade-polling` 17: assinatura, só recarrega com mudança,
  retry, backoff, pausa oculta). Duas asserções estáticas antigas
  atualizadas para a nova forma, intenção preservada.
- `npm run build`: limpo.
- Adaptador Cloudflare em cópia `scratch-estabilidade`: **exit 0**,
  cópia apagada.
- Smoke local: `/` 200, `/manager/login` 200,
  `/api/manager/orders-version` 401 sem sessão,
  `/api/manager/order-alerts` 401 sem sessão.
- Não testado ao vivo: 1102 sob várias abas, troca de contas e erro
  forçado só se provam no aparelho dele, após deploy.

## Arquivos

Novos: `src/components/ErrorScreen.tsx`, 5 `error.tsx`/`global-error`,
`src/lib/auth/polling-session.ts`,
`src/app/api/manager/orders-version/route.ts`,
`src/modules/orders/polling.ts`,
`src/modules/orders/components/useAdaptivePolling.ts`, 2 arquivos de
teste, este relatório. Alterados: `src/lib/auth/manager.ts`, login
(página/ações), callback de auth, layout do painel, rota de alerta,
`GlobalOrderAlert`, `OrdersAutoRefresh`, `OperationAutoRefresh`,
`OrderTracking`, `listOrders`, páginas Pedidos/Cozinha/`DeliveryScreen`,
`decisoes.md`, `package.json` 0.18.0.
