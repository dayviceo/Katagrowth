import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { parsePlatformHost } from "@/lib/tenancy/resolve-tenant";

/**
 * Middleware de tenant (Fase 2 - local) + refresh de sessao Supabase
 * nas rotas /master (Fase 3) e /manager (Fase 4).
 * Fase 1, secao 1.1 / secao 4: o tenant_id valido vem da sessao e do dominio
 * resolvido, nunca de campo enviado pelo cliente.
 *
 * Sem variaveis Supabase configuradas, o refresh de sessao e ignorado e
 * as rotas /master redirecionam para /master/login pelo layout.
 */
export async function middleware(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const parsed = parsePlatformHost(host);
  const response = NextResponse.next();
  if (parsed.kind === "tenant-subdomain") {
    response.headers.set("x-tenant-slug", parsed.slug);
    response.headers.set("x-tenant-domain", host);
  } else if (parsed.kind === "platform") {
    response.headers.set("x-tenant-domain", host);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && anonKey && (request.nextUrl.pathname.startsWith("/master") || request.nextUrl.pathname.startsWith("/manager"))) {
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    // Refresh da sessao (renova o token quando necessario).
    await supabase.auth.getUser();
  }

  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
