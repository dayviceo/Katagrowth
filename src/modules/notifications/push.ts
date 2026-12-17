/**
 * notifications/push - Web Push (PWA) REAL no servidor (Edge).
 *
 * Envio de verdade via webpush.ts (RFC 8291 aes128gcm + VAPID RFC
 * 8292, só WebCrypto/fetch): busca as assinaturas em push_subscriptions
 * (migration 0021), envia para cada aparelho em paralelo e apaga a
 * linha quando o serviço de push responde 404/410 (assinatura morta).
 *
 * Configuração (uma vez, gratuita):
 *   NEXT_PUBLIC_VAPID_PUBLIC_KEY  (publica, vai ao navegador)
 *   VAPID_PRIVATE_KEY             (server-only; 32 bytes raw base64url
 *                                  do `web-push generateVAPIDKeys`,
 *                                  ou PKCS8)
 *   VAPID_SUBJECT                 (ex.: mailto:contato@katagrowth.com.br)
 * Sem as tres, nada quebra: sent=false com o motivo, e a tela de avisos
 * diz honestamente que o push esta pendente de configuração.
 * WhatsApp/SMS automaticos sao fase paga separada.
 *
 * Best-effort por contrato: nenhuma função daqui lanca — quem chama
 * (pedido novo, convite, atribuição) nunca falha por causa do push.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  sendPushNotification,
  type SendPushOptions,
  type VapidConfig,
} from "@/modules/notifications/webpush";
import {
  parseBrowserPushSubscription,
  safePushLink,
  type BrowserPushSubscription,
} from "@/modules/notifications/push-shared";

export interface PushPayload {
  title: string;
  body: string;
  link: string;
}

export interface PushSendResult {
  /** true quando pelo menos um aparelho aceitou (HTTP 2xx). */
  sent: boolean;
  /** Assinaturas encontradas para o(s) membro(s). */
  subscriptions: number;
  /** Entregas aceitas pelo serviço de push (HTTP 2xx). */
  delivered: number;
  /** Assinaturas expiradas (404/410) apagadas do banco. */
  removed: number;
  reason: string;
}

export interface PushSendOptions extends SendPushOptions {
  /** Ambiente injetavel para teste; padrão process.env. */
  env?: Record<string, string | undefined>;
}

export function getVapidConfig(
  env: Record<string, string | undefined> = process.env,
): VapidConfig | null {
  const publicKey = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  const subject = env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}

export function isPushConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return getVapidConfig(env) !== null;
}

interface SubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
}

async function sendToSubscriptions(
  service: SupabaseClient,
  rows: SubscriptionRow[],
  payload: PushPayload,
  options: PushSendOptions,
): Promise<PushSendResult> {
  const vapid = getVapidConfig(options.env);
  if (!vapid) {
    return {
      sent: false,
      subscriptions: rows.length,
      delivered: 0,
      removed: 0,
      reason: "Push pendente de configuração: faltam as chaves VAPID no ambiente.",
    };
  }
  if (rows.length === 0) {
    return {
      sent: false,
      subscriptions: 0,
      delivered: 0,
      removed: 0,
      reason: "Nenhum aparelho assinou o push ainda.",
    };
  }

  // Link sempre interno do painel, titulo/corpo com teto: payload de
  // aviso nunca vira vetor para fora do app nem estoura o aes128gcm.
  const safePayload: PushPayload = {
    title: payload.title.slice(0, 120) || "KataGrowth",
    body: payload.body.slice(0, 500),
    link: safePushLink(payload.link),
  };
  const results = await Promise.all(
    rows.map(async (row) => {
      const result = await sendPushNotification(
        { endpoint: row.endpoint, p256dh: row.p256dh, authKey: row.auth_key },
        safePayload,
        vapid,
        options,
      );
      let removed = false;
      if (result.expired) {
        const { error } = await service.from("push_subscriptions").delete().eq("id", row.id);
        removed = !error;
      }
      return { ...result, removed };
    }),
  );

  const delivered = results.filter((r) => r.ok).length;
  const removed = results.filter((r) => r.removed).length;
  const failures = results.filter((r) => !r.ok && !r.expired);
  const reason =
    delivered > 0
      ? `Push entregue a ${delivered} de ${rows.length} aparelho(s).` +
        (removed > 0 ? ` ${removed} assinatura(s) expirada(s) removida(s).` : "")
      : removed === rows.length
        ? "Todas as assinaturas estavam expiradas e foram removidas."
        : `Push não entregue (${failures
            .map((r) => (r.status > 0 ? `HTTP ${r.status}` : (r.error ?? "sem resposta")))
            .join("; ")}).`;
  return { sent: delivered > 0, subscriptions: rows.length, delivered, removed, reason };
}

function failureResult(error: unknown): PushSendResult {
  return {
    sent: false,
    subscriptions: 0,
    delivered: 0,
    removed: 0,
    reason: `Push não enviado: ${error instanceof Error ? error.message : "erro desconhecido"}.`,
  };
}

/** Envia push para todos os aparelhos assinados do membro. */
export async function sendWebPushToMember(
  service: SupabaseClient,
  memberId: string,
  payload: PushPayload,
  options: PushSendOptions = {},
): Promise<PushSendResult> {
  return sendWebPushToMembers(service, [memberId], payload, options);
}

/** Envia o mesmo push para varios membros (uma consulta, envios em paralelo). */
export async function sendWebPushToMembers(
  service: SupabaseClient,
  memberIds: string[],
  payload: PushPayload,
  options: PushSendOptions = {},
): Promise<PushSendResult> {
  try {
    const uniqueIds = [...new Set(memberIds.filter(Boolean))];
    if (uniqueIds.length === 0) {
      return {
        sent: false,
        subscriptions: 0,
        delivered: 0,
        removed: 0,
        reason: "Nenhum membro para avisar.",
      };
    }
    const { data, error } = await service
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth_key")
      .in("member_id", uniqueIds);
    if (error) return failureResult(new Error(error.message));
    return await sendToSubscriptions(service, (data ?? []) as SubscriptionRow[], payload, options);
  } catch (e) {
    return failureResult(e);
  }
}

/**
 * Envia push para os membros ATIVOS das funções dadas no tenant
 * (ex.: pedido novo para dono/gerente/atendente/cozinha + quem leva).
 */
export async function sendWebPushToRoles(
  service: SupabaseClient,
  tenantId: string,
  roles: string[],
  payload: PushPayload,
  options: PushSendOptions = {},
): Promise<PushSendResult> {
  try {
    if (roles.length === 0) {
      return {
        sent: false,
        subscriptions: 0,
        delivered: 0,
        removed: 0,
        reason: "Nenhuma função para avisar.",
      };
    }
    const { data, error } = await service
      .from("tenant_members")
      .select("id")
      .eq("tenant_id", tenantId)
      .in("role", roles)
      .eq("status", "active");
    if (error) return failureResult(new Error(error.message));
    const memberIds = ((data ?? []) as { id: string }[]).map((row) => row.id);
    return await sendWebPushToMembers(service, memberIds, payload, options);
  } catch (e) {
    return failureResult(e);
  }
}

/* ---- Assinatura por aparelho/membro (rota autenticada) ---- */

export interface PushSubscriptionOwner {
  tenantId: string;
  memberId: string;
  userId: string;
}

/**
 * Registra (ou reassina) ESTE aparelho para o membro da sessao. Quem
 * chama deriva tenant/membro/usuario da sessao no servidor — nunca de
 * parametro do cliente. O endpoint e unico por aparelho: se o mesmo
 * aparelho trocar de conta/membro, a linha passa para o membro atual
 * (e o membro anterior para de receber neste aparelho). A funcao
 * (papel) nao fica congelada na linha: o envio por papel le
 * tenant_members ativo na hora, entao troca de funcao/desativacao
 * vale sem reassinar.
 */
export async function registerPushSubscription(
  service: SupabaseClient,
  owner: PushSubscriptionOwner,
  rawSubscription: unknown,
): Promise<{ ok: true; subscription: BrowserPushSubscription } | { ok: false; reason: string }> {
  const subscription = parseBrowserPushSubscription(rawSubscription);
  if (!subscription) {
    return { ok: false, reason: "Assinatura de push inválida neste aparelho." };
  }
  const { error } = await service.from("push_subscriptions").upsert(
    {
      tenant_id: owner.tenantId,
      member_id: owner.memberId,
      user_id: owner.userId,
      endpoint: subscription.endpoint,
      p256dh: subscription.p256dh,
      auth_key: subscription.authKey,
    },
    { onConflict: "endpoint" },
  );
  if (error) return { ok: false, reason: `Não foi possível registrar este aparelho: ${error.message}` };
  return { ok: true, subscription };
}

/**
 * Remove a assinatura deste aparelho SOMENTE se ela pertence ao membro
 * da sessao (endpoint de outro membro nao e apagavel por aqui).
 */
export async function removePushSubscription(
  service: SupabaseClient,
  owner: Pick<PushSubscriptionOwner, "memberId">,
  endpoint: unknown,
): Promise<{ ok: boolean; reason: string }> {
  if (typeof endpoint !== "string" || !endpoint.trim() || endpoint.length > 2048) {
    return { ok: false, reason: "Aparelho não identificado para desativar." };
  }
  const { error } = await service
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint.trim())
    .eq("member_id", owner.memberId);
  if (error) return { ok: false, reason: `Não foi possível remover o registro: ${error.message}` };
  return { ok: true, reason: "Registro deste aparelho removido." };
}

/**
 * Teste real de envio para o PROPRIO aparelho do membro: a consulta
 * exige member_id da sessao E o endpoint deste aparelho, entao nao da
 * para testar (nem apitar) no aparelho de outra pessoa. O resultado
 * distingue aceito pelo servico de push (2xx) de exibido no aparelho
 * — o segundo, so a pessoa confirma olhando a tela.
 */
export async function sendTestPushToOwnDevice(
  service: SupabaseClient,
  owner: Pick<PushSubscriptionOwner, "memberId">,
  endpoint: unknown,
  options: PushSendOptions = {},
): Promise<PushSendResult> {
  try {
    if (typeof endpoint !== "string" || !endpoint.trim() || endpoint.length > 2048) {
      return {
        sent: false,
        subscriptions: 0,
        delivered: 0,
        removed: 0,
        reason: "Aparelho não identificado. Ative os avisos neste aparelho e tente de novo.",
      };
    }
    const { data, error } = await service
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth_key")
      .eq("member_id", owner.memberId)
      .eq("endpoint", endpoint.trim())
      .limit(1);
    if (error) return failureResult(new Error(error.message));
    return await sendToSubscriptions(
      service,
      (data ?? []) as SubscriptionRow[],
      {
        title: "Teste de aviso do KataGrowth",
        body: "Se você está vendo isto com o app fechado, o push deste aparelho funciona.",
        link: "/manager/notifications",
      },
      { ttlSeconds: 600, urgency: "high", timeoutMs: 5000, ...options },
    );
  } catch (e) {
    return failureResult(e);
  }
}
