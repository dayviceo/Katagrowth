// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * Recuperação de senha — pedido do link, agora no servidor.
 * Antes a página chamava o Supabase direto do navegador (sem rate
 * limit nem anti-robô). Aqui: 5 pedidos/10min por IP + Turnstile
 * quando configurado + resetPasswordForEmail server-side (anon key;
 * nenhuma service_role envolvida).
 *
 * Resposta SEMPRE genérica (200) para e-mail válido/inválido,
 * existente ou não, Supabase configurado ou não: a rota não revela
 * se um e-mail tem conta. Só rate limit (429) e Turnstile (400)
 * respondem diferente — nenhum dos dois depende do e-mail.
 *
 * redirectTo sem open redirect: a origem é a de NEXT_PUBLIC_SITE_URL
 * quando configurada (Host forjado da requisição é ignorado); sem ela,
 * a origem da própria requisição. O destino pós-reset passa por
 * sanitizePostResetPath (só logins internos conhecidos) e o caminho é
 * montado por buildResetRedirectUrl (/auth/reset-password).
 */
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { buildResetRedirectUrl, sanitizePostResetPath } from "@/lib/auth/password-reset";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { guardRateLimit } from "@/lib/security/request-guard";
import { TURNSTILE_MESSAGE, verifyTurnstileToken } from "@/lib/security/turnstile";

const GENERIC_MESSAGE =
  "Se esse e-mail tiver conta, um link de recuperação foi enviado. Abra o link neste aparelho para definir a senha nova.";

function genericResponse() {
  return NextResponse.json({ ok: true, message: GENERIC_MESSAGE });
}

/** Origem confiável para o link do e-mail (sem open redirect). */
function trustedOrigin(request: Request): string {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (siteUrl) {
    try {
      const parsed = new URL(siteUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.origin;
    } catch {
      /* NEXT_PUBLIC_SITE_URL inválida: cai para a origem da requisição */
    }
  }
  return new URL(request.url).origin;
}

export async function POST(request: Request) {
  const guard = guardRateLimit("forgot-password", RATE_LIMITS.forgotPassword, request.headers);
  if (!guard.ok) {
    return NextResponse.json(
      { ok: false, error: guard.message },
      { status: 429, headers: { "Retry-After": String(guard.retryAfterSeconds ?? 60) } },
    );
  }

  let body: { email?: unknown; next?: unknown; turnstileToken?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return genericResponse();
  }

  const turnstile = await verifyTurnstileToken(
    typeof body.turnstileToken === "string" ? body.turnstileToken : null,
    guard.ip,
  );
  if (!turnstile.ok) {
    return NextResponse.json({ ok: false, error: TURNSTILE_MESSAGE }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const next = sanitizePostResetPath(typeof body.next === "string" ? body.next : null);
  const redirectTo = `${buildResetRedirectUrl(trustedOrigin(request))}?next=${encodeURIComponent(next)}`;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (email && supabaseUrl && anonKey) {
    try {
      const supabase = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      // Erro (e-mail inexistente, limite do provedor...) é engolido de
      // propósito: a resposta genérica não pode revelar o motivo.
      await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    } catch {
      /* idem: genérico sempre */
    }
  }
  return genericResponse();
}
