/** Host de preview Cloudflare (branch): nunca mostrar estetica antiga. Puro/testavel. */
export function isPreviewHost(host: string): boolean {
  const h = host.toLowerCase().split(":")[0];
  return /^[a-z0-9-]+-preview\.katagrowth\.pages\.dev$/.test(h) || h === "sprint1-preview.katagrowth.pages.dev";
}
export function previewRedirectPath(host: string, pathname: string): string | null {
  if (!isPreviewHost(host)) return null;
  if (pathname === "/") return "/preview/menu/cantina-teste";
  if (pathname === "/manager" || pathname === "/manager/orders") return "/preview/manager";
  if (pathname.startsWith("/menu/")) return `/preview${pathname}`;
  return null;
}
