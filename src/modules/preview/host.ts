/** Host de preview Cloudflare (branch): nunca mostrar estetica antiga. Puro/testavel. */
export function isPreviewHost(host: string): boolean {
  const h = host.toLowerCase().split(":")[0];
  return /^[a-z0-9-]+-preview\.katagrowth\.pages\.dev$/.test(h) || h === "sprint1-preview.katagrowth.pages.dev";
}
const MANAGER_TELA: Record<string, string> = {
  "/manager": "hoje", "/manager/orders": "pedidos", "/manager/finance": "dinheiro",
  "/manager/customers": "clientes", "/manager/catalog": "pratos", "/manager/addons": "pratos",
  "/manager/qr": "qr", "/manager/team": "equipe", "/manager/settings": "config",
  "/manager/identity": "config", "/manager/subscription": "conta",
  "/manager/notifications": "avisos", "/manager/kitchen": "pedidos",
  "/manager/waiter": "pedidos", "/manager/courier": "pedidos", "/manager/stats": "dinheiro",
};
export function previewRedirectPath(host: string, pathname: string): string | null {
  if (!isPreviewHost(host)) return null;
  if (pathname === "/") return "/preview/menu/cantina-teste";
  const tela = MANAGER_TELA[pathname];
  if (tela) return tela === "hoje" ? "/preview/manager" : `/preview/manager?tela=${tela}`;
  if (pathname.startsWith("/manager/")) return "/preview/manager?tela=mais";
  if (pathname.startsWith("/menu/")) return `/preview${pathname}`;
  return null;
}
