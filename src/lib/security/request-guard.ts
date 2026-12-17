/**
 * Porta única das actions/rotas públicas: rate limit por IP + Turnstile
 * (quando configurado). Server-only (usa next/headers quando nenhum
 * header é passado) — nunca importar de componente cliente.
 *
 * Ordem: rate limit primeiro (barato e protege a cota do siteverify);
 * Turnstile depois. Tentativa barrada no Turnstile também consome o
 * balde do rate limit — é o comportamento anti-abuso desejado.
 */
import { headers } from "next/headers";
import {
  RATE_LIMIT_MESSAGE,
  checkRateLimitForIp,
  clientIpFromHeaders,
  type RateLimitRule,
} from "./rate-limit";
import { TURNSTILE_MESSAGE, verifyTurnstileFromFormData } from "./turnstile";

export type GuardResult =
  | { ok: true; ip: string }
  | {
      ok: false;
      ip: string;
      kind: "rate-limit" | "turnstile";
      /** Mensagem pronta para a pessoa, em pt-BR. */
      message: string;
      retryAfterSeconds?: number;
    };

export function requestIp(headersLike?: { get(name: string): string | null }): string {
  return clientIpFromHeaders(headersLike ?? headers());
}

/** Só rate limit (rotas JSON sem formulário, ex.: POST /api/orders). */
export function guardRateLimit(
  scope: string,
  rule: RateLimitRule,
  headersLike?: { get(name: string): string | null },
): GuardResult {
  const ip = requestIp(headersLike);
  const gate = checkRateLimitForIp(scope, ip, rule);
  if (!gate.allowed) {
    return {
      ok: false,
      ip,
      kind: "rate-limit",
      message: RATE_LIMIT_MESSAGE(gate.retryAfterSeconds),
      retryAfterSeconds: gate.retryAfterSeconds,
    };
  }
  return { ok: true, ip };
}

/** Rate limit + Turnstile do formulário (actions de login/signup/etc.). */
export async function guardFormRequest(
  formData: FormData,
  scope: string,
  rule: RateLimitRule,
): Promise<GuardResult> {
  const gate = guardRateLimit(scope, rule);
  if (!gate.ok) return gate;
  const turnstile = await verifyTurnstileFromFormData(formData, gate.ip);
  if (!turnstile.ok) {
    return { ok: false, ip: gate.ip, kind: "turnstile", message: TURNSTILE_MESSAGE };
  }
  return gate;
}
