// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";
export const dynamic = "force-dynamic";

import { loadMenuManifestInfo, resolveTenantIdentifier } from "@/modules/menu/service";
import { buildMenuManifest } from "@/modules/pwa/menu-manifest";

/**
 * Manifest PWA do cardápio público, por restaurante (multi-tenant):
 * /menu/<slug-ou-domínio>/manifest.webmanifest. Nome, logo e cor vêm
 * das visões públicas; restaurante desconhecido/não publicado -> 404,
 * nunca o manifest de outro tenant.
 */
export async function GET(request: Request, { params }: { params: { domain: string } }) {
  const identifier = resolveTenantIdentifier(request.headers.get("x-tenant-slug"), params.domain);
  let info: Awaited<ReturnType<typeof loadMenuManifestInfo>> = null;
  try {
    info = await loadMenuManifestInfo(identifier);
  } catch {
    return new Response("Cardápio indisponível no momento.", { status: 503 });
  }
  if (!info) return new Response("Restaurante não encontrado.", { status: 404 });
  return new Response(JSON.stringify(buildMenuManifest(info)), {
    headers: {
      "content-type": "application/manifest+json; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
}
