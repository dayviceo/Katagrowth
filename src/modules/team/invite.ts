/**
 * team/invite - convite com link (2026-12-16).
 * O dono cadastra o funcionario e recebe um LINK /convite/[token] para
 * copiar ou mandar no WhatsApp (wa.me com mensagem pronta; quem envia
 * e o dono — nao fingimos envio automatico). O token puro so existe
 * no link; no banco fica o SHA-256 (invite_token_hash, migration 0021).
 * Validade padrao: 7 dias. Usado/expirado/invalido tem tela honesta.
 *
 * E-mail automatico: Brevo gratuito (API) quando BREVO_API_KEY +
 * EMAIL_FROM configurados (modules/email/brevo.ts); sem isso, desligado
 * e honesto. WhatsApp automatico e SMS automatico NAO sao ligados:
 * oficial e pago / nao oficial viola termos e arrisca banimento; SMS
 * gratuito confiavel nao existe. WhatsApp continua manual (wa.me).
 */
import { phoneDigits } from "@/modules/orders/customer";
import {
  buildInviteEmail,
  sendEmailViaBrevo,
  type EmailEnv,
  type EmailSendStatus,
} from "@/modules/email/brevo";

export const INVITE_TTL_DAYS = 7;

export type InviteState = "valid" | "expired" | "used" | "invalid" | "inactive";

export interface InviteRecordLike {
  status: string;
  invite_expires_at: string | null;
  invite_used_at: string | null;
}

/** Estado do convite a partir do registro (puro, testavel). */
export function inviteState(
  record: InviteRecordLike | null | undefined,
  now: Date = new Date(),
): InviteState {
  if (!record) return "invalid";
  if (record.invite_used_at || record.status === "active") return "used";
  if (record.status === "inactive") return "inactive";
  if (record.status !== "pending") return "invalid";
  if (record.invite_expires_at && Date.parse(record.invite_expires_at) <= now.getTime()) {
    return "expired";
  }
  return "valid";
}

export const INVITE_STATE_MESSAGES: Record<Exclude<InviteState, "valid">, string> = {
  expired: "Este link de convite expirou. Peca ao dono do restaurante para gerar um novo link na tela Equipe.",
  used: "Este convite ja foi usado e o acesso ja esta ativo. E so entrar pelo login com o seu e-mail.",
  invalid: "Este link de convite nao e valido. Confira se copiou o link inteiro ou peca um novo ao dono.",
  inactive: "Este convite foi desativado pelo restaurante. Fale com o dono se isso foi um engano.",
};

/** Token aleatorio seguro (base64url, 32 bytes) — so vai no link. */
export function generateInviteToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** SHA-256 hex do token, para gravar/comparar sem guardar o token puro. */
export async function hashInviteToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function inviteExpiryFrom(now: Date = new Date()): string {
  return new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function inviteUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/convite/${token}`;
}

/**
 * Link wa.me com a mensagem pronta. Retorna null sem telefone valido —
 * a tela mostra "copiar link" como caminho sempre disponivel.
 */
export function inviteWhatsAppUrl(input: {
  phone: string | null | undefined;
  employeeName: string;
  restaurantName: string;
  roleLabel: string;
  url: string;
}): string | null {
  const digits = phoneDigits(input.phone ?? "");
  if (digits.length < 10) return null;
  const full = digits.startsWith("55") ? digits : `55${digits}`;
  const text =
    `Ola, ${input.employeeName}! Voce foi cadastrado(a) como ${input.roleLabel} no ${input.restaurantName} (KataGrowth). ` +
    `Abra este link para confirmar seus dados, criar sua senha e liberar sua tela de trabalho: ${input.url} ` +
    `(o link vale por ${INVITE_TTL_DAYS} dias)`;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

/* ---------------- envio automatico: e-mail Brevo (gratuito) ---------------- */

export type InviteChannel = "email" | "sms";

export interface InviteSendResult {
  sent: boolean;
  channel: InviteChannel;
  /** sent | failed | not_configured (sms: sempre not_configured). */
  status: EmailSendStatus;
  reason: string;
  messageId: string | null;
}

/**
 * Envia o convite por e-mail via Brevo (plano free) quando configurado.
 * Sem BREVO_API_KEY/EMAIL_FROM: sent=false, status not_configured, com
 * o motivo — nunca finge envio, e o link/WhatsApp manual segue valendo.
 * SMS: nao implementado de proposito (gratuito confiavel nao existe;
 * opcao paga foi descartada pelo Dayvidson em 2026-12-16).
 */
export async function sendInviteAutomatically(
  input: {
    channel: InviteChannel;
    to: string;
    url: string;
    employeeName?: string;
    restaurantName?: string;
    roleLabel?: string;
    expiresAt?: string | null;
  },
  deps: { env?: EmailEnv; fetchFn?: typeof fetch } = {},
): Promise<InviteSendResult> {
  if (input.channel === "sms") {
    return {
      sent: false,
      channel: "sms",
      status: "not_configured",
      reason:
        "SMS automatico nao e ligado: nao existe opcao gratuita confiavel (provedor de SMS e pago). Use e-mail, copiar link ou WhatsApp.",
      messageId: null,
    };
  }
  const email = buildInviteEmail({
    employeeName: input.employeeName ?? "funcionario",
    restaurantName: input.restaurantName ?? "restaurante",
    roleLabel: input.roleLabel ?? "equipe",
    url: input.url,
    expiresAt: input.expiresAt,
  });
  const result = await sendEmailViaBrevo(
    {
      to: { email: input.to, name: input.employeeName },
      ...email,
      tags: ["katagrowth-convite"],
    },
    deps,
  );
  return {
    sent: result.status === "sent",
    channel: "email",
    status: result.status,
    reason: result.reason,
    messageId: result.messageId,
  };
}
