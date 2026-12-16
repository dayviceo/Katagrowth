/**
 * team/invite - convite com link (2026-12-16).
 * O dono cadastra o funcionario e recebe um LINK /convite/[token] para
 * copiar ou mandar no WhatsApp (wa.me com mensagem pronta; quem envia
 * e o dono — nao fingimos envio automatico). O token puro so existe
 * no link; no banco fica o SHA-256 (invite_token_hash, migration 0021).
 * Validade padrao: 7 dias. Usado/expirado/invalido tem tela honesta.
 *
 * E-mail automatico e SMS NAO existem ainda: exigem SMTP proprio
 * (ex.: Resend) e provedor de SMS pago. A estrutura plugavel abaixo
 * fica DESLIGADA sem configuracao e diz isso, em vez de fingir envio.
 */
import { phoneDigits } from "@/modules/orders/customer";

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

/* ---------------- envio automatico: plugavel e desligado ---------------- */

export type InviteChannel = "email" | "sms";

export interface InviteSendResult {
  sent: boolean;
  channel: InviteChannel;
  reason: string;
}

/**
 * Estrutura pronta para envio automatico, DESLIGADA sem configuracao.
 * E-mail exige SMTP proprio (ex.: Resend + dominio verificado) porque
 * o e-mail embutido do Supabase tem limite baixo e nao e para producao;
 * SMS exige provedor pago (ex.: Twilio/Zenvia). Enquanto as variaveis
 * nao existirem, retorna sent=false com o motivo — nunca finge envio.
 */
export async function sendInviteAutomatically(input: {
  channel: InviteChannel;
  to: string;
  url: string;
}): Promise<InviteSendResult> {
  const configured =
    input.channel === "email"
      ? Boolean(process.env.INVITE_EMAIL_API_KEY && process.env.INVITE_EMAIL_FROM)
      : Boolean(process.env.INVITE_SMS_API_KEY && process.env.INVITE_SMS_FROM);
  if (!configured) {
    return {
      sent: false,
      channel: input.channel,
      reason:
        input.channel === "email"
          ? "E-mail automatico nao configurado (exige SMTP proprio, ex.: Resend). Use copiar link ou WhatsApp."
          : "SMS automatico nao configurado (exige provedor pago). Use copiar link ou WhatsApp.",
    };
  }
  // Com as variaveis presentes, a integracao entra aqui (fetch ao
  // provedor). Ate la, honestidade: nada foi enviado.
  return {
    sent: false,
    channel: input.channel,
    reason: "Provedor configurado mas integracao de envio ainda nao ligada nesta versao.",
  };
}
