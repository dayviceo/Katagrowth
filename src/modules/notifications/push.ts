/**
 * notifications/push - Web Push (PWA) PREPARADO, nao fingido.
 *
 * O que existe nesta entrega:
 * - service worker (public/sw.js) que recebe push e abre o link;
 * - assinatura do aparelho gravada em push_subscriptions (0021) pela
 *   tela de avisos, com a chave publica VAPID;
 * - este modulo de envio no servidor com a interface pronta.
 *
 * O que falta para apitar com o app fechado: gerar o par de chaves
 * VAPID (gratuito, uma vez) e configurar no ambiente:
 *   NEXT_PUBLIC_VAPID_PUBLIC_KEY  (publica, vai ao navegador)
 *   VAPID_PRIVATE_KEY             (server-only)
 *   VAPID_SUBJECT                 (ex.: mailto:contato@katagrowth.com.br)
 * Sem essas variaveis, sendWebPush retorna sent=false com o motivo e
 * a tela de avisos diz honestamente que o push esta pendente de
 * configuracao. WhatsApp/SMS automaticos sao fase paga separada.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export function isPushConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.VAPID_SUBJECT,
  );
}

export interface PushSendResult {
  sent: boolean;
  subscriptions: number;
  reason: string;
}

/**
 * Envia push para as assinaturas do membro. Interface pronta; a
 * criptografia RFC 8291 + assinatura VAPID entram junto da
 * configuracao das chaves (documentado no relatorio). Nunca finge:
 * sem chaves, sent=false.
 */
export async function sendWebPushToMember(
  service: SupabaseClient,
  memberId: string,
  payload: { title: string; body: string; link: string },
): Promise<PushSendResult> {
  void payload;
  const { data } = await service
    .from("push_subscriptions")
    .select("id")
    .eq("member_id", memberId);
  const subscriptions = (data ?? []).length;
  if (!isPushConfigured()) {
    return {
      sent: false,
      subscriptions,
      reason: "Push pendente de configuracao: faltam as chaves VAPID no ambiente.",
    };
  }
  if (subscriptions === 0) {
    return { sent: false, subscriptions, reason: "Nenhum aparelho assinou o push ainda." };
  }
  return {
    sent: false,
    subscriptions,
    reason: "Chaves presentes, mas o envio criptografado entra na ativacao do push (ver relatorio).",
  };
}
