/**
 * email/brevo - envio automático de e-mail transacional (2026-12-16).
 *
 * Canal gratuito escolhido: Brevo plano free (API transacional,
 * remetente verificado; limite diario do plano free - conferir na
 * página oficial). Chamada via fetch (edge-compatible, sem SDK, sem
 * SMTP no runtime). Server-only: a chave nunca vai ao navegador.
 *
 * Sem BREVO_API_KEY + EMAIL_FROM: NAO envia e NAO finge - retorna
 * status "not_configured" com o motivo, e o fluxo manual (copiar link
 * / WhatsApp do dono) continua sendo o caminho. Falha da API também
 * nunca quebra o fluxo principal: retorna "failed" com motivo curto.
 */

import { formatDate } from "@/lib/format";

export type EmailSendStatus = "sent" | "failed" | "not_configured";

export interface EmailSendResult {
  status: EmailSendStatus;
  /** Motivo legível para a tela Equipe/auditoria (sem segredos). */
  reason: string;
  /** messageId do Brevo quando aceito (rastreio nos logs do Brevo). */
  messageId: string | null;
}

export interface EmailEnv {
  BREVO_API_KEY?: string;
  EMAIL_FROM?: string;
  [key: string]: string | undefined;
}

export interface EmailMessage {
  to: { email: string; name?: string };
  subject: string;
  htmlContent: string;
  textContent: string;
  tags?: string[];
}

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/** "KataGrowth <convites@exemplo.com>" ou só o e-mail. Null se inválido. */
export function parseEmailFrom(raw: string | undefined | null): { name: string; email: string } | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  const match = value.match(/^(.*?)\s*<\s*([^<>]+?)\s*>$/);
  if (match) {
    const email = match[2].trim();
    if (!EMAIL_RE.test(email)) return null;
    return { name: match[1].trim().replace(/^"|"$/g, "") || "KataGrowth", email };
  }
  if (!EMAIL_RE.test(value)) return null;
  return { name: "KataGrowth", email: value };
}

export function emailConfigured(env: EmailEnv = process.env): boolean {
  return Boolean((env.BREVO_API_KEY ?? "").trim()) && parseEmailFrom(env.EMAIL_FROM) !== null;
}

export const EMAIL_NOT_CONFIGURED_REASON =
  "E-mail automático desligado: falta configurar BREVO_API_KEY e EMAIL_FROM (Brevo gratuito). Use copiar link ou WhatsApp.";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatExpiry(expiresAt: string | null | undefined): string {
  if (!expiresAt) return "7 dias";
  const formatted = formatDate(expiresAt);
  return formatted === "—" ? "7 dias" : formatted;
}

/** E-mail de convite do funcionário (pt-BR, HTML + texto). Puro. */
export function buildInviteEmail(input: {
  employeeName: string;
  restaurantName: string;
  roleLabel: string;
  url: string;
  expiresAt?: string | null;
}): { subject: string; htmlContent: string; textContent: string } {
  const expiry = formatExpiry(input.expiresAt);
  const subject = `Convite para trabalhar no ${input.restaurantName} (KataGrowth)`;
  const textContent = [
    `Olá, ${input.employeeName}!`,
    "",
    `Você foi cadastrado(a) como ${input.roleLabel} no ${input.restaurantName}, pelo KataGrowth.`,
    "Abra o link abaixo para confirmar seus dados, criar sua senha (ou entrar com Google) e liberar sua tela de trabalho:",
    input.url,
    "",
    `O link vale até ${expiry}. Se expirar, peça um novo ao dono do restaurante.`,
    "Se você não esperava este convite, ignore este e-mail.",
  ].join("\n");
  const htmlContent = [
    `<p>Olá, ${escapeHtml(input.employeeName)}!</p>`,
    `<p>Você foi cadastrado(a) como <strong>${escapeHtml(input.roleLabel)}</strong> no ` +
      `<strong>${escapeHtml(input.restaurantName)}</strong>, pelo KataGrowth.</p>`,
    `<p>Toque no botão abaixo para confirmar seus dados, criar sua senha (ou entrar com Google) ` +
      `e liberar sua tela de trabalho:</p>`,
    `<p style="margin:24px 0"><a href="${escapeHtml(input.url)}" ` +
      `style="display:inline-block;background:#146c3e;color:#ffffff;text-decoration:none;` +
      `font-weight:bold;padding:14px 28px;border-radius:999px">Aceitar convite e criar senha</a></p>`,
    `<p>Se o botão não funcionar, copie e cole este endereço no navegador:<br>` +
      `<a href="${escapeHtml(input.url)}">${escapeHtml(input.url)}</a></p>`,
    `<p>O link vale até ${escapeHtml(expiry)}. Se expirar, peça um novo ao dono do restaurante.</p>`,
    `<p>Se você não esperava este convite, ignore este e-mail.</p>`,
  ].join("\n");
  return { subject, htmlContent, textContent };
}

/** Aviso ao dono: convite aceito. Puro. */
export function buildInviteAcceptedEmail(input: {
  employeeName: string;
  restaurantName: string;
  roleLabel: string;
}): { subject: string; htmlContent: string; textContent: string } {
  const subject = `Convite aceito no ${input.restaurantName} (KataGrowth)`;
  const textContent =
    `${input.employeeName} aceitou o convite e ativou o acesso como ${input.roleLabel} ` +
    `no ${input.restaurantName}. Veja na tela Equipe do KataGrowth.`;
  const htmlContent =
    `<p><strong>${escapeHtml(input.employeeName)}</strong> aceitou o convite e ativou o acesso ` +
    `como <strong>${escapeHtml(input.roleLabel)}</strong> no ` +
    `<strong>${escapeHtml(input.restaurantName)}</strong>.</p>` +
    `<p>Veja na tela Equipe do KataGrowth.</p>`;
  return { subject, htmlContent, textContent };
}

type FetchFn = typeof fetch;

/**
 * Envia via API do Brevo. Nunca lanca: sem configuração retorna
 * not_configured; erro HTTP/rede retorna failed com motivo curto
 * (status + código do Brevo quando houver, sem ecoar a chave).
 */
export async function sendEmailViaBrevo(
  message: EmailMessage,
  deps: { env?: EmailEnv; fetchFn?: FetchFn } = {},
): Promise<EmailSendResult> {
  const env = deps.env ?? process.env;
  const apiKey = (env.BREVO_API_KEY ?? "").trim();
  const sender = parseEmailFrom(env.EMAIL_FROM);
  if (!apiKey || !sender) {
    return { status: "not_configured", reason: EMAIL_NOT_CONFIGURED_REASON, messageId: null };
  }
  if (!EMAIL_RE.test(message.to.email)) {
    return { status: "failed", reason: "E-mail do destinatario inválido.", messageId: null };
  }
  const fetchFn = deps.fetchFn ?? fetch;
  try {
    const response = await fetchFn(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: message.to.email, ...(message.to.name ? { name: message.to.name } : {}) }],
        subject: message.subject,
        htmlContent: message.htmlContent,
        textContent: message.textContent,
        ...(message.tags?.length ? { tags: message.tags } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json().catch(() => null)) as
      | { messageId?: string; code?: string; message?: string }
      | null;
    if (!response.ok) {
      const detail = data?.code ? ` (${data.code})` : "";
      return {
        status: "failed",
        reason: `Brevo recusou o envio: HTTP ${response.status}${detail}. Confira remetente verificado, chave e limite diario do plano free.`,
        messageId: null,
      };
    }
    return {
      status: "sent",
      reason: "E-mail enviado pelo Brevo.",
      messageId: data?.messageId ?? null,
    };
  } catch {
    return {
      status: "failed",
      reason: "Falha de rede ao falar com o Brevo. O convite continua válido pelo link/WhatsApp.",
      messageId: null,
    };
  }
}
