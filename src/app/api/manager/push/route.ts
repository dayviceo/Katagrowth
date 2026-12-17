// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * PUSH DO PROPRIO APARELHO - assinar, reassinar, desativar e testar.
 *
 * Autenticacao/autorizacao: sessao do Manager (getManagerSessionState);
 * tenant, membro, usuario e papel vem do vinculo no servidor, NUNCA do
 * corpo da requisicao. O cliente so entrega a assinatura do navegador
 * (endpoint + chaves publicas do aparelho) ou o endpoint para
 * desativar/testar. Escrita via service_role depois dessa validacao —
 * antes, o cliente gravava direto em push_subscriptions com RLS so por
 * user_id, o que deixava apontar a assinatura para outro membro/tenant.
 *
 * Acoes:
 * - subscribe: registra/reassina este aparelho para o membro logado
 *   (tambem usado pelo service worker em pushsubscriptionchange e pela
 *   sincronizacao ao abrir a tela de Avisos).
 * - unsubscribe: apaga a linha deste aparelho se ela e do membro.
 * - test: envio real server-side SOMENTE para este aparelho do membro;
 *   o resultado diz se o servico de push aceitou (2xx) — nao inventa
 *   exibicao no aparelho.
 *
 * CSRF: POST com cookie de sessao exige mesma origem (Origin ou
 * Sec-Fetch-Site), como as server actions ja fazem por padrao.
 */
import { NextResponse } from "next/server";
import { getManagerSessionState } from "@/lib/auth/manager";
import { createServiceRoleClient } from "@/lib/supabase/server";
import {
  isPushConfigured,
  registerPushSubscription,
  removePushSubscription,
  sendTestPushToOwnDevice,
} from "@/modules/notifications/push";

const MAX_BODY_BYTES = 8192;

function isSameOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite) return secFetchSite === "same-origin" || secFetchSite === "none";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }

  const state = await getManagerSessionState();
  if (state.kind === "no-session" || state.kind === "no-tenant" || state.kind === "config") {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (state.kind === "transient") {
    return NextResponse.json(
      { error: "Não foi possível confirmar sua sessão agora. Tente de novo." },
      { status: 503 },
    );
  }
  if (state.kind === "blocked") {
    return NextResponse.json({ error: "Acesso ao painel suspenso." }, { status: 403 });
  }
  const manager = state.manager;
  const owner = {
    tenantId: manager.tenantId,
    memberId: manager.member.id,
    userId: manager.user.id,
  };

  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Pedido grande demais." }, { status: 413 });
  }
  let body: { action?: unknown; subscription?: unknown; endpoint?: unknown };
  try {
    body = JSON.parse(rawBody) as typeof body;
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  let service;
  try {
    service = createServiceRoleClient();
  } catch {
    return NextResponse.json({ error: "Servidor não configurado." }, { status: 503 });
  }

  if (body.action === "subscribe") {
    const result = await registerPushSubscription(service, owner, body.subscription);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ ok: true, role: manager.role });
  }

  if (body.action === "unsubscribe") {
    const result = await removePushSubscription(service, owner, body.endpoint);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "test") {
    if (!isPushConfigured()) {
      return NextResponse.json(
        {
          sent: false,
          subscriptions: 0,
          delivered: 0,
          removed: 0,
          reason: "Push pendente de configuração: faltam as chaves VAPID no ambiente.",
        },
        { status: 503 },
      );
    }
    const result = await sendTestPushToOwnDevice(service, owner, body.endpoint);
    // 200 mesmo sem entrega: o corpo carrega o resultado honesto
    // (aceito/expirado/sem assinatura) para a tela explicar.
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
}
