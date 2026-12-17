/**
 * delivery - geocoding gratuito + links de navegacao (puro/testavel).
 * Ordem: cache no banco -> BrasilAPI CEP v2 (coordenada quando existe)
 * -> Geoapify SOMENTE se a chave existir (sem chave funciona sem,
 * declarado). Nenhuma falha de geocoding trava o pedido: sem
 * coordenada, a zona resolve por bairro e o mapa nao aparece.
 */
import { normalizeNeighborhood, type GeoPoint } from "@/modules/delivery/zones";

export interface StructuredAddress {
  cep: string | null;
  street: string | null;
  number: string | null;
  district: string | null;
  complement: string | null;
  city: string | null;
  uf: string | null;
}

/** "Rua X, 123 - Centro, Blumenau/SC, CEP 89010-000" (+ complemento). */
export function composeStructuredAddress(address: StructuredAddress): string {
  const streetLine = [address.street, address.number].filter(Boolean).join(", ");
  const cityUf = [address.city, address.uf].filter(Boolean).join("/");
  const parts = [
    streetLine || null,
    address.complement,
    address.district,
    cityUf || null,
    address.cep ? `CEP ${address.cep}` : null,
  ].filter((p): p is string => !!p && p.trim().length > 0);
  return parts.join(" - ").replace(" - CEP", ", CEP");
}

/** Chave do cache: endereco normalizado (sem acento/caixa/pontuacao). */
export function geocodeAddressKey(address: StructuredAddress): string {
  const raw = [
    address.street,
    address.number,
    address.district,
    address.city,
    address.uf,
    address.cep?.replace(/\D/g, ""),
  ]
    .filter(Boolean)
    .join(" ");
  return normalizeNeighborhood(raw).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
}

function validPoint(lat: unknown, lng: unknown): GeoPoint | null {
  const latitude = typeof lat === "string" ? Number(lat) : lat;
  const longitude = typeof lng === "string" ? Number(lng) : lng;
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

/** BrasilAPI CEP v2: { location: { coordinates: { latitude, longitude } } } */
export function parseBrasilApiCepCoordinates(data: unknown): GeoPoint | null {
  if (!data || typeof data !== "object") return null;
  const location = (data as Record<string, unknown>).location;
  if (!location || typeof location !== "object") return null;
  const coords = (location as Record<string, unknown>).coordinates;
  if (!coords || typeof coords !== "object") return null;
  const c = coords as Record<string, unknown>;
  return validPoint(c.latitude, c.longitude);
}

export function brasilApiCepUrl(cep: string): string {
  return `https://brasilapi.com.br/api/cep/v2/${cep.replace(/\D/g, "")}`;
}

/** Geoapify geocoding: { features: [{ properties: { lat, lon } }] } */
export function parseGeoapifyCoordinates(data: unknown): GeoPoint | null {
  if (!data || typeof data !== "object") return null;
  const features = (data as Record<string, unknown>).features;
  if (!Array.isArray(features) || features.length === 0) return null;
  const props = (features[0] as Record<string, unknown>)?.properties;
  if (!props || typeof props !== "object") return null;
  const p = props as Record<string, unknown>;
  return validPoint(p.lat, p.lon);
}

export function geoapifyGeocodeUrl(address: StructuredAddress, apiKey: string): string {
  const text = composeStructuredAddress(address);
  const params = new URLSearchParams({
    text,
    format: "geojson",
    limit: "1",
    lang: "pt",
    apiKey,
  });
  return `https://api.geoapify.com/v1/geocode/search?${params.toString()}`;
}

export type GeoFetchFn = (
  url: string,
  init: { signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

async function fetchJson(
  url: string,
  fetchFn: GeoFetchFn,
  timeoutMs: number,
): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface GeocodeResult {
  point: GeoPoint;
  source: "brasilapi" | "geoapify";
}

/**
 * Tenta coordenada sem nunca lancar. BrasilAPI so com CEP completo;
 * Geoapify so com chave. Sem nenhum = null (pedido segue por bairro).
 */
export async function geocodeAddress(
  address: StructuredAddress,
  options?: { geoapifyKey?: string | null; fetchFn?: GeoFetchFn; timeoutMs?: number },
): Promise<GeocodeResult | null> {
  const fetchFn: GeoFetchFn = options?.fetchFn ?? ((url, init) => fetch(url, init));
  const timeoutMs = options?.timeoutMs ?? 4000;
  const cepDigits = (address.cep ?? "").replace(/\D/g, "");
  if (cepDigits.length === 8) {
    const data = await fetchJson(brasilApiCepUrl(cepDigits), fetchFn, timeoutMs);
    const point = parseBrasilApiCepCoordinates(data);
    if (point) return { point, source: "brasilapi" };
  }
  const key = options?.geoapifyKey?.trim();
  if (key) {
    const data = await fetchJson(geoapifyGeocodeUrl(address, key), fetchFn, timeoutMs);
    const point = parseGeoapifyCoordinates(data);
    if (point) return { point, source: "geoapify" };
  }
  return null;
}

/* ---------------- navegacao do entregador ---------------- */

export interface NavigationLinks {
  googleMaps: string;
  waze: string;
}

/** Links de navegacao por coordenada (preferida) ou endereco texto. */
export function navigationLinks(
  addressText: string | null,
  point: GeoPoint | null,
): NavigationLinks | null {
  const query = point
    ? `${point.latitude},${point.longitude}`
    : addressText?.trim()
      ? addressText.trim()
      : null;
  if (!query) return null;
  const encoded = encodeURIComponent(query);
  return {
    googleMaps: `https://www.google.com/maps/dir/?api=1&destination=${encoded}`,
    waze: point
      ? `https://waze.com/ul?ll=${point.latitude}%2C${point.longitude}&navigate=yes`
      : `https://waze.com/ul?q=${encoded}&navigate=yes`,
  };
}
