import { NextResponse, type NextRequest } from "next/server";
import { parsePlatformHost } from "@/lib/tenancy/resolve-tenant";

/**
 * Middleware de tenant (Fase 2 - local).
 * Fase 1, secao 1.1 / secao 4: o tenant_id valido vem da sessao e do dominio
 * resolvido, nunca de campo enviado pelo cliente.
 *
 * LIMITACAO HONESTA DA FASE 2: ainda nao existe projeto Supabase ao vivo,
 * portanto este middleware NAO consulta a tabela tenant_domains. Ele apenas
 * faz o parsing do Host (subdominio de katagrowth.com.br) e injeta os
 * headers x-tenant-slug / x-tenant-domain para as rotas usarem.
 * A consulta a tenant_domains + bloqueio de tenant suspenso/expirado entra
 * no passo "Aplicar no Supabase" (ver docs/fase-2-relatorio-abertura.md).
 */
export function middleware(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const parsed = parsePlatformHost(host);
  const response = NextResponse.next();
  if (parsed.kind === "tenant-subdomain") {
    response.headers.set("x-tenant-slug", parsed.slug);
    response.headers.set("x-tenant-domain", host);
  } else if (parsed.kind === "platform") {
    response.headers.set("x-tenant-domain", host);
  }
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
