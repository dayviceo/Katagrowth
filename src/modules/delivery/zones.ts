/**
 * delivery - zonas de entrega (regras puras, sem banco/DOM).
 * Zona casa por bairro normalizado (sem acento/caixa) e/ou por raio
 * em km a partir do restaurante (distancia em linha reta, declarada
 * como estimativa). Sem zona casando: fallback editavel do dono —
 * taxa padrao atual ou bloqueio com mensagem clara. O servidor e
 * quem resolve e cobra; o cliente so exibe a previsao.
 */

export type DeliveryFallback = "default_fee" | "block";

export interface DeliveryZone {
  id: string;
  name: string;
  neighborhoods: string[];
  radiusKm: number | null;
  feeCents: number;
  minOrderCents: number;
  etaMinutes: number | null;
  isActive: boolean;
  sortOrder: number;
}

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export type ZoneResolution =
  | {
      status: "zone";
      zone: DeliveryZone;
      matchedBy: "neighborhood" | "radius";
      distanceKm: number | null;
      feeCents: number;
      minOrderCents: number;
      etaMinutes: number | null;
    }
  | {
      status: "fallback";
      feeCents: number;
      minOrderCents: number;
      etaMinutes: number | null;
    }
  | { status: "blocked"; message: string };

/** "São José " -> "sao jose". Comparacao de bairro sem acento/caixa. */
export function normalizeNeighborhood(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Distancia em linha reta (haversine), km. Estimativa declarada. */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface ZoneResolveInput {
  district: string | null;
  destination: GeoPoint | null;
  origin: GeoPoint | null;
  fallback: DeliveryFallback;
  defaultFeeCents: number;
  defaultMinOrderCents: number;
  defaultEtaMinutes: number | null;
}

/**
 * Resolve a zona na ordem configurada (sortOrder, depois nome).
 * Bairro tem prioridade sobre raio dentro da mesma zona; entre zonas,
 * a primeira que casar (por bairro ou raio) vence — ordem do dono.
 * Zona so de raio sem coordenada de destino/origem nao casa (nunca
 * inventa distancia): cai no fallback honesto.
 */
export function resolveDeliveryZone(
  zones: DeliveryZone[],
  input: ZoneResolveInput,
): ZoneResolution {
  const active = zones
    .filter((z) => z.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pt-BR"));
  const district = input.district ? normalizeNeighborhood(input.district) : "";
  const distanceKm =
    input.destination && input.origin ? haversineKm(input.origin, input.destination) : null;

  // 1) bairro (sinal mais forte e sem depender de coordenada)
  if (district) {
    for (const zone of active) {
      if (zone.neighborhoods.some((n) => normalizeNeighborhood(n) === district)) {
        return {
          status: "zone",
          zone,
          matchedBy: "neighborhood",
          distanceKm,
          feeCents: zone.feeCents,
          minOrderCents: zone.minOrderCents,
          etaMinutes: zone.etaMinutes ?? input.defaultEtaMinutes,
        };
      }
    }
  }
  // 2) raio (exige coordenada real dos dois lados)
  if (distanceKm !== null) {
    for (const zone of active) {
      if (zone.radiusKm !== null && distanceKm <= zone.radiusKm) {
        return {
          status: "zone",
          zone,
          matchedBy: "radius",
          distanceKm,
          feeCents: zone.feeCents,
          minOrderCents: zone.minOrderCents,
          etaMinutes: zone.etaMinutes ?? input.defaultEtaMinutes,
        };
      }
    }
  }
  if (active.length === 0 || input.fallback === "default_fee") {
    return {
      status: "fallback",
      feeCents: input.defaultFeeCents,
      minOrderCents: input.defaultMinOrderCents,
      etaMinutes: input.defaultEtaMinutes,
    };
  }
  return {
    status: "blocked",
    message:
      "Ainda não entregamos neste bairro. Confira o bairro digitado ou fale com o restaurante.",
  };
}

/** Linha do banco (delivery_zones / public_menu_delivery_zones). */
export interface DeliveryZoneRow {
  id: string;
  name: string;
  neighborhoods: string[] | null;
  radius_km: number | string | null;
  fee_cents: number;
  min_order_cents: number;
  eta_minutes: number | null;
  is_active?: boolean | null;
  sort_order: number;
}

export function zoneFromRow(row: DeliveryZoneRow): DeliveryZone {
  const radius = row.radius_km === null ? null : Number(row.radius_km);
  return {
    id: row.id,
    name: row.name,
    neighborhoods: (row.neighborhoods ?? []).filter((n) => typeof n === "string" && n.trim()),
    radiusKm: radius !== null && Number.isFinite(radius) && radius > 0 ? radius : null,
    feeCents: row.fee_cents,
    minOrderCents: row.min_order_cents,
    etaMinutes: row.eta_minutes,
    isActive: row.is_active ?? true,
    sortOrder: row.sort_order,
  };
}

/** Lista de bairros digitada (virgula ou quebra de linha) -> array limpo. */
export function parseNeighborhoodsInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[,\n;]/)) {
    const name = part.trim().replace(/\s+/g, " ").slice(0, 80);
    if (!name) continue;
    const key = normalizeNeighborhood(name);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
    if (result.length >= 100) break;
  }
  return result;
}
