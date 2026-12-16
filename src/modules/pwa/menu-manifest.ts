/**
 * Manifest instalável do cardápio público, por restaurante.
 * Construtor puro (testável): nome/logo/cor vêm das visões públicas
 * public_menu_tenants / public_menu_branding; os ícones KataGrowth
 * entram sempre como base para o navegador considerar instalável
 * mesmo quando o restaurante ainda não enviou logo.
 */

export interface MenuManifestInfo {
  name: string;
  slug: string;
  logoUrl: string | null;
  primaryColor: string | null;
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function buildMenuManifest(info: MenuManifestInfo) {
  const name = info.name.trim() || "Cardápio";
  const slug = info.slug.trim();
  const startUrl = `/menu/${encodeURIComponent(slug)}`;
  const themeColor =
    info.primaryColor && HEX_COLOR.test(info.primaryColor.trim())
      ? info.primaryColor.trim().toLowerCase()
      : "#146c3e";

  const icons: { src: string; sizes: string; type: string; purpose: string }[] = [];
  if (info.logoUrl) {
    icons.push({ src: info.logoUrl, sizes: "any", type: "image/png", purpose: "any" });
  }
  icons.push(
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  );

  return {
    name,
    short_name: name.length > 24 ? `${name.slice(0, 23).trimEnd()}…` : name,
    description: `Cardápio digital de ${name}: veja produtos e preços e peça pelo celular.`,
    lang: "pt-BR",
    dir: "ltr",
    id: startUrl,
    start_url: startUrl,
    scope: startUrl,
    display: "standalone",
    orientation: "portrait",
    theme_color: themeColor,
    background_color: "#f7f7f5",
    icons,
  };
}
