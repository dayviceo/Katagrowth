// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * Retorno do login com Google (OAuth) e de links de e-mail do Supabase.
 * Troca o code pela sessão, ativa convite pendente do e-mail (igual ao
 * login por senha) e volta para o caminho interno pedido. Erro do
 * provedor (ex.: Google desligado) vira mensagem especifica no login.
 */
import { NextResponse } from "next/server";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { mapAuthError } from "@/lib/auth/auth-errors";
import { activatePendingInvites } from "@/modules/team/service";

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/manager";
  if (raw.includes("\\") || /[\u0000-\u0020\u007f]/.test(raw)) return "/manager";
  return raw.slice(0, 500);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const providerError =
    url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (providerError) {
    const mapped = mapAuthError(providerError);
    const loginPath = next.startsWith("/menu") || next.startsWith("/cliente")
      ? "/cliente/login"
      : "/manager/login";
    return NextResponse.redirect(
      new URL(`${loginPath}?error=${encodeURIComponent(mapped.message)}&next=${encodeURIComponent(next)}`, url.origin),
    );
  }
  const code = url.searchParams.get("code");
  if (code) {
    const supabase = createSessionClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const mapped = mapAuthError(error);
      const loginPath = next.startsWith("/menu") || next.startsWith("/cliente")
        ? "/cliente/login"
        : "/manager/login";
      return NextResponse.redirect(
        new URL(`${loginPath}?error=${encodeURIComponent(mapped.message)}&next=${encodeURIComponent(next)}`, url.origin),
      );
    }
    if (data.user) {
      try {
        await activatePendingInvites(createServiceRoleClient(), data.user);
      } catch {
        /* portão do Manager tenta de novo; convite por link tem tela própria */
      }
    }
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
