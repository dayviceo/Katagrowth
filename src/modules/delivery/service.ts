/**
 * delivery - serviço de zonas/geocoding (servidor).
 * Manager: sessão do membro (RLS isola o tenant). Checkout: service_role
 * resolve zona e taxa — o cliente nunca manda taxa. Geocoding com
 * cache por tenant; falha externa nunca trava o pedido.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  geocodeAddress,
  geocodeAddressKey,
  type StructuredAddress,
} from "@/modules/delivery/geo";
import {
  resolveDeliveryZone,
  zoneFromRow,
  type DeliveryZone,
  type DeliveryZoneRow,
  type GeoPoint,
  type ZoneResolution,
} from "@/modules/delivery/zones";
import type { OrderSettings } from "@/modules/orders/types";

const ZONE_COLUMNS =
  "id, name, neighborhoods, radius_km, fee_cents, min_order_cents, eta_minutes, is_active, sort_order";

/** Zonas do tenant (todas, p/ Manager; só ativas quando activeOnly). */
export async function listDeliveryZones(
  client: SupabaseClient,
  tenantId: string,
  options?: { activeOnly?: boolean },
): Promise<DeliveryZone[]> {
  let query = client
    .from("delivery_zones")
    .select(ZONE_COLUMNS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (options?.activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error) throw new Error(`Falha ao listar zonas de entrega: ${error.message}`);
  return ((data ?? []) as DeliveryZoneRow[]).map(zoneFromRow);
}

export interface DeliveryZoneInput {
  name: string;
  neighborhoods: string[];
  radiusKm: number | null;
  feeCents: number;
  minOrderCents: number;
  etaMinutes: number | null;
  isActive: boolean;
  sortOrder: number;
}

function zoneRow(input: DeliveryZoneInput) {
  return {
    name: input.name,
    neighborhoods: input.neighborhoods,
    radius_km: input.radiusKm,
    fee_cents: input.feeCents,
    min_order_cents: input.minOrderCents,
    eta_minutes: input.etaMinutes,
    is_active: input.isActive,
    sort_order: input.sortOrder,
  };
}

export async function createDeliveryZone(
  client: SupabaseClient,
  tenantId: string,
  input: DeliveryZoneInput,
): Promise<DeliveryZone> {
  const { data, error } = await client
    .from("delivery_zones")
    .insert({ tenant_id: tenantId, ...zoneRow(input) })
    .select(ZONE_COLUMNS)
    .single();
  if (error) throw new Error(`Falha ao criar zona de entrega: ${error.message}`);
  return zoneFromRow(data as DeliveryZoneRow);
}

export async function updateDeliveryZone(
  client: SupabaseClient,
  tenantId: string,
  zoneId: string,
  input: DeliveryZoneInput,
): Promise<DeliveryZone> {
  const { data, error } = await client
    .from("delivery_zones")
    .update(zoneRow(input))
    .eq("id", zoneId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .select(ZONE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Falha ao editar zona de entrega: ${error.message}`);
  if (!data) throw new Error("Zona de entrega não encontrada neste restaurante.");
  return zoneFromRow(data as DeliveryZoneRow);
}

/** Exclusão suave: pedidos antigos mantêm o snapshot do nome da zona. */
export async function deleteDeliveryZone(
  client: SupabaseClient,
  tenantId: string,
  zoneId: string,
): Promise<void> {
  const { data, error } = await client
    .from("delivery_zones")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("id", zoneId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`Falha ao excluir zona de entrega: ${error.message}`);
  if (!data) throw new Error("Zona de entrega não encontrada neste restaurante.");
}

/**
 * Coordenada do destino: cache do tenant -> BrasilAPI -> Geoapify
 * (só com chave). Grava no cache quando obtém. Nunca lança.
 */
export async function resolveDestinationPoint(
  service: SupabaseClient,
  tenantId: string,
  address: StructuredAddress,
): Promise<GeoPoint | null> {
  const key = geocodeAddressKey(address);
  try {
    if (key.length >= 3) {
      const { data } = await service
        .from("geocode_cache")
        .select("latitude, longitude")
        .eq("tenant_id", tenantId)
        .eq("address_key", key)
        .limit(1)
        .maybeSingle();
      if (data) {
        return {
          latitude: Number((data as { latitude: number }).latitude),
          longitude: Number((data as { longitude: number }).longitude),
        };
      }
    }
    const result = await geocodeAddress(address, {
      geoapifyKey: process.env.NEXT_PUBLIC_GEOAPIFY_KEY ?? null,
    });
    if (!result) return null;
    if (key.length >= 3) {
      await service.from("geocode_cache").upsert(
        {
          tenant_id: tenantId,
          address_key: key,
          latitude: result.point.latitude,
          longitude: result.point.longitude,
          source: result.source,
        },
        { onConflict: "tenant_id,address_key" },
      );
    }
    return result.point;
  } catch {
    return null; // geocoding é conveniência; pedido segue por bairro
  }
}

export interface DeliveryResolution {
  resolution: ZoneResolution;
  destination: GeoPoint | null;
}

/**
 * Resolve zona/taxa/mínimo/tempo do delivery no servidor.
 * Sem zonas cadastradas = comportamento atual (taxa padrão), sem
 * depender de geocoding. Com zonas, tenta coordenada p/ raio/mapa.
 */
export async function resolveDelivery(
  service: SupabaseClient,
  tenantId: string,
  settings: OrderSettings,
  address: StructuredAddress,
): Promise<DeliveryResolution> {
  let zones: DeliveryZone[] = [];
  try {
    zones = await listDeliveryZones(service, tenantId, { activeOnly: true });
  } catch {
    zones = []; // migration 0026 pendente: delivery segue como hoje
  }
  const origin =
    settings.originLatitude !== null && settings.originLongitude !== null
      ? { latitude: settings.originLatitude, longitude: settings.originLongitude }
      : null;
  const needsPoint = zones.some((z) => z.radiusKm !== null) || origin !== null;
  const destination = needsPoint
    ? await resolveDestinationPoint(service, tenantId, address)
    : null;
  const resolution = resolveDeliveryZone(zones, {
    district: address.district,
    destination,
    origin,
    fallback: settings.deliveryFallback,
    defaultFeeCents: settings.deliveryFeeCents,
    defaultMinOrderCents: settings.minOrderCents,
    defaultEtaMinutes: settings.etaMinutes,
  });
  return { resolution, destination };
}
