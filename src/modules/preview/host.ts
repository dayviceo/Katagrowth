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
  "/manager/domains": "config", "/manager/support": "mais",
};
/**
 * Rotas que NUNCA podem ser redirecionadas pelo host preview: sao o destino
 * das guardas de auth (login/signup/suspenso) e downloads reais. Redirecionar
 * /manager/login pra /preview/manager cria loop (guarda devolve pro login) —
 * ERR_TOO_MANY_REDIRECTS visto pelo Dayvidson em 2026-12-31.
 */
const NEVER_REDIRECT = [
  "/manager/login", "/manager/signup", "/manager/suspended",
  "/manager/finance/export", "/manager/finance/print",
  "/auth/", "/preview/", "/api/",
];
export function previewRedirectPath(host: string, pathname: string): string | null {
  if (!isPreviewHost(host)) return null;
  if (NEVER_REDIRECT.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`))) return null;
  if (pathname === "/") return "/preview/menu/cantina-teste";
  const tela = MANAGER_TELA[pathname];
  if (tela) return tela === "hoje" ? "/preview/manager" : `/preview/manager?tela=${tela}`;
  if (pathname.startsWith("/manager/catalog/")) return "/preview/manager?tela=pratos";
  if (pathname.startsWith("/menu/")) return `/preview${pathname}`;
  // Rota desconhecida sob /manager: NAO redirecionar em massa (foi a causa do
  // loop). Deixa a rota real responder (404 ou guarda de auth, sem ciclo).
  return null;
}
