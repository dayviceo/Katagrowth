import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { parsePlatformHost } from "@/lib/tenancy/resolve-tenant";
import { previewRedirectPath } from "@/modules/preview/host";

/**
 * Middleware de tenant (Fase 2 - local) + refresh de sessão Supabase
 * nas rotas /master (Fase 3) e /manager (Fase 4).
 * Fase 1, secao 1.1 / secao 4: o tenant_id válido vem da sessão e do domínio
 * resolvido, nunca de campo enviado pelo cliente.
 *
 * Sem variáveis Supabase configuradas, o refresh de sessão e ignorado e
 * as rotas /master redirecionam para /master/login pelo layout.
 */
export async function middleware(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const previewPath = previewRedirectPath(host, request.nextUrl.pathname);
  if (previewPath) {
    const dest = request.nextUrl.clone();
    const [path, query] = previewPath.split("?");
    dest.pathname = path;
    if (query) { const q=new URLSearchParams(dest.search); new URLSearchParams(query).forEach((v,k)=>q.set(k,v)); dest.search=`?${q}`; }
    return NextResponse.redirect(dest);
  }
  const parsed = parsePlatformHost(host);
  // Os headers precisam ir nos REQUEST headers para as Server Components
  // lerem via headers(): headers setados só na resposta não chegam na
  // página (bug encontrado no smoke test da Fase 5: /menu/qualquer com
  // Host cantina.katagrowth.com.br resolvia "qualquer", não "cantina").
  // Os mesmos valores seguem também na resposta, para observabilidade.
  const requestHeaders = new Headers(request.headers);
  // Caminho atual para o layout do Manager filtrar acesso por função.
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  if (parsed.kind === "tenant-subdomain") {
    requestHeaders.set("x-tenant-slug", parsed.slug);
    requestHeaders.set("x-tenant-domain", host);
  } else if (parsed.kind === "platform") {
    requestHeaders.set("x-tenant-domain", host);
  }
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (parsed.kind === "tenant-subdomain") {
    response.headers.set("x-tenant-slug", parsed.slug);
    response.headers.set("x-tenant-domain", host);
  } else if (parsed.kind === "platform") {
    response.headers.set("x-tenant-domain", host);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && anonKey && (request.nextUrl.pathname.startsWith("/master") || request.nextUrl.pathname.startsWith("/manager") || request.nextUrl.pathname.startsWith("/preview/manager"))) {
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    // Refresh da sessão (renova o token quando necessário).
    await supabase.auth.getUser();
  }

  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
