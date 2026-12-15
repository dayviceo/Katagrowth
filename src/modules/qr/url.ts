/**
 * qr - URLs publicas e renderizacao do QR (Fase 7).
 *
 * Formato documentado para a Fase 9 (pedidos):
 * - Menu geral:  {origem}/menu/{slug}
 * - Mesa:        {origem}/menu/{slug}?mesa={numero}&qr={token}
 * O parametro `mesa` identifica a mesa para o cliente e para o
 * futuro pedido; o `qr` e o token unico da linha em qr_codes, para
 * a Fase 9 validar que o pedido veio de um QR real daquela mesa.
 * Nesta fase o menu publico apenas exibe "Mesa N" quando `mesa`
 * vem valido; nenhum pedido e criado.
 *
 * Origem: NEXT_PUBLIC_SITE_URL quando configurada (producao:
 * https://katagrowth.pages.dev); senao, a origem da requisicao.
 * Nunca um dominio que ainda nao resolve (katagrowth.com.br).
 */
import qrcode from "qrcode-generator";

export function resolvePublicOrigin(
  envSiteUrl: string | undefined | null,
  host: string | null,
  proto: string | null,
): string {
  const fromEnv = (envSiteUrl ?? "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^\s/]+$/.test(fromEnv)) return fromEnv;
  if (host) return `${proto === "http" ? "http" : "https"}://${host}`;
  return "";
}

export function menuUrl(origin: string, slug: string): string {
  return `${origin}/menu/${encodeURIComponent(slug)}`;
}

export function tableMenuUrl(
  origin: string,
  slug: string,
  tableNumber: number,
  token: string,
): string {
  const params = new URLSearchParams({ mesa: String(tableNumber), qr: token });
  return `${menuUrl(origin, slug)}?${params.toString()}`;
}

/** Matriz de modulos do QR (true = modulo escuro). Nivel M. */
export function qrModules(text: string): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  return Array.from({ length: count }, (_, row) =>
    Array.from({ length: count }, (_, col) => qr.isDark(row, col)),
  );
}

/**
 * SVG autonomo do QR (para baixar/imprimir). Gerado so com numeros
 * da matriz — nenhum texto do usuario entra no SVG.
 */
export function qrSvg(text: string, margin = 2): string {
  const modules = qrModules(text);
  const count = modules.length;
  const size = count + margin * 2;
  let path = "";
  modules.forEach((row, r) => {
    row.forEach((dark, c) => {
      if (dark) path += `M${c + margin} ${r + margin}h1v1h-1z`;
    });
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" ` +
    `shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#ffffff"/>` +
    `<path d="${path}" fill="#000000"/></svg>`
  );
}

export function qrSvgDataUrl(text: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg(text))}`;
}
