import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  haversineKm,
  normalizeNeighborhood,
  parseNeighborhoodsInput,
  resolveDeliveryZone,
  type DeliveryZone,
} from "@/modules/delivery/zones";
import {
  composeStructuredAddress,
  geocodeAddress,
  geocodeAddressKey,
  navigationLinks,
  parseBrasilApiCepCoordinates,
  parseGeoapifyCoordinates,
} from "@/modules/delivery/geo";
import { parseOrderSettings, priceCart } from "@/modules/orders/pricing";
import { createOrderSchema, deliveryZoneSchema } from "@/modules/orders/schemas";
import { validateCheckoutFields } from "@/modules/orders/customer";
import { DEFAULT_ORDER_SETTINGS } from "@/modules/orders/types";

const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf-8");

const zone = (patch: Partial<DeliveryZone>): DeliveryZone => ({
  id: "z1",
  name: "Centro",
  neighborhoods: ["Centro", "Velha"],
  radiusKm: null,
  feeCents: 700,
  minOrderCents: 3000,
  etaMinutes: 45,
  isActive: true,
  sortOrder: 0,
  ...patch,
});
const baseInput = {
  district: "centro",
  destination: null,
  origin: null,
  fallback: "default_fee" as const,
  defaultFeeCents: 500,
  defaultMinOrderCents: 2000,
  defaultEtaMinutes: 40,
};

describe("zonas de entrega (0026)", () => {
  it("bairro casa sem acento/caixa e vence o raio", () => {
    expect(normalizeNeighborhood(" São José ")).toBe("sao jose");
    const res = resolveDeliveryZone(
      [zone({ neighborhoods: ["São José"], radiusKm: 1 })],
      { ...baseInput, district: "SAO JOSE" },
    );
    expect(res.status).toBe("zone");
    if (res.status === "zone") {
      expect(res.matchedBy).toBe("neighborhood");
      expect(res.feeCents).toBe(700);
      expect(res.etaMinutes).toBe(45);
    }
  });

  it("raio casa com coordenada real; sem coordenada não inventa distância", () => {
    const origin = { latitude: -26.9194, longitude: -49.0661 };
    const near = { latitude: -26.93, longitude: -49.07 };
    expect(haversineKm(origin, near)).toBeGreaterThan(1);
    expect(haversineKm(origin, near)).toBeLessThan(2);
    const zones = [zone({ neighborhoods: [], radiusKm: 5 })];
    const withPoint = resolveDeliveryZone(zones, {
      ...baseInput,
      district: "Outro",
      origin,
      destination: near,
    });
    expect(withPoint.status).toBe("zone");
    const withoutPoint = resolveDeliveryZone(zones, { ...baseInput, district: "Outro", origin });
    expect(withoutPoint.status).toBe("fallback");
  });

  it("fallback editável: taxa padrão ou bloqueio com mensagem clara", () => {
    const zones = [zone({})];
    const fallback = resolveDeliveryZone(zones, { ...baseInput, district: "Longe" });
    expect(fallback).toMatchObject({ status: "fallback", feeCents: 500 });
    const blocked = resolveDeliveryZone(zones, {
      ...baseInput,
      district: "Longe",
      fallback: "block",
    });
    expect(blocked.status).toBe("blocked");
    if (blocked.status === "blocked") expect(blocked.message).toContain("não entregamos");
    // Sem zona cadastrada: comportamento atual mesmo com bloqueio ligado.
    expect(resolveDeliveryZone([], { ...baseInput, fallback: "block" }).status).toBe("fallback");
    // Zona inativa não casa.
    expect(
      resolveDeliveryZone([zone({ isActive: false })], baseInput).status,
    ).toBe("fallback");
  });

  it("ordem do dono decide entre zonas que casam", () => {
    const res = resolveDeliveryZone(
      [zone({ id: "b", name: "B", sortOrder: 2 }), zone({ id: "a", name: "A", sortOrder: 1 })],
      baseInput,
    );
    expect(res.status === "zone" && res.zone.name).toBe("A");
    expect(parseNeighborhoodsInput("Centro, Velha\ncentro; Itoupava")).toEqual([
      "Centro",
      "Velha",
      "Itoupava",
    ]);
  });

  it("priceCart cobra taxa da zona e mínimo é o maior (zona não afrouxa)", () => {
    const catalog = {
      products: [
        {
          id: "p1",
          tenant_id: "t1",
          name: "Burger",
          price_cents: 2500,
          is_available: true,
          deleted_at: null,
        },
      ],
      groups: [],
      options: [],
      productGroupIds: new Map(),
    };
    const items = [{ productId: "p1", quantity: 1, note: null, addonOptionIds: [] }];
    expect(() =>
      priceCart("t1", items, catalog, "delivery", DEFAULT_ORDER_SETTINGS, {
        feeCents: 700,
        minOrderCents: 3000,
      }),
    ).toThrow(/mínimo para o seu bairro/);
    const priced = priceCart(
      "t1",
      [{ ...items[0], quantity: 2 }],
      catalog,
      "delivery",
      DEFAULT_ORDER_SETTINGS,
      { feeCents: 700, minOrderCents: 3000 },
    );
    expect(priced.deliveryFeeCents).toBe(700);
    expect(priced.totalCents).toBe(5700);
  });

  it("configuração: fallback/coordenada inválidos caem no padrão seguro", () => {
    const parsed = parseOrderSettings({
      orders: { deliveryFallback: "block", originLatitude: -26.9, originLongitude: -49.06 },
    });
    expect(parsed.deliveryFallback).toBe("block");
    expect(parsed.originLatitude).toBeCloseTo(-26.9);
    const half = parseOrderSettings({ orders: { originLatitude: -26.9 } });
    expect(half.originLatitude).toBeNull();
    expect(half.originLongitude).toBeNull();
    expect(parseOrderSettings({ orders: { deliveryFallback: "x" } }).deliveryFallback).toBe(
      "default_fee",
    );
  });

  it("schema da zona exige bairro ou raio", () => {
    const ok = deliveryZoneSchema.safeParse({
      name: "Centro",
      neighborhoods: ["Centro"],
      radiusKm: null,
      feeCents: 700,
      minOrderCents: 0,
      etaMinutes: null,
      isActive: true,
      sortOrder: 0,
    });
    expect(ok.success).toBe(true);
    const bad = deliveryZoneSchema.safeParse({
      name: "Vazia",
      neighborhoods: [],
      radiusKm: null,
      feeCents: 0,
      minOrderCents: 0,
      etaMinutes: null,
      isActive: true,
      sortOrder: 0,
    });
    expect(bad.success).toBe(false);
  });
});

describe("endereço estruturado + geocoding gratuito", () => {
  const address = {
    cep: "89010-000",
    street: "Rua XV de Novembro",
    number: "123",
    district: "Centro",
    complement: "Apto 4",
    city: "Blumenau",
    uf: "SC",
  };

  it("compõe texto e chave de cache normalizada", () => {
    expect(composeStructuredAddress(address)).toContain("Rua XV de Novembro, 123");
    expect(composeStructuredAddress(address)).toContain("CEP 89010-000");
    expect(geocodeAddressKey(address)).toBe(geocodeAddressKey({ ...address, street: "RUA XV DE NOVEMBRO" }));
  });

  it("parse BrasilAPI/Geoapify defensivo", () => {
    expect(
      parseBrasilApiCepCoordinates({
        location: { coordinates: { latitude: "-26.9194", longitude: "-49.0661" } },
      }),
    ).toEqual({ latitude: -26.9194, longitude: -49.0661 });
    expect(parseBrasilApiCepCoordinates({ location: { coordinates: {} } })).toBeNull();
    expect(
      parseGeoapifyCoordinates({ features: [{ properties: { lat: -26.9, lon: -49.06 } }] }),
    ).toEqual({ latitude: -26.9, longitude: -49.06 });
    expect(parseGeoapifyCoordinates({ features: [] })).toBeNull();
  });

  it("sem chave Geoapify usa BrasilAPI; falha externa retorna null sem lançar", async () => {
    const ok = await geocodeAddress(address, {
      fetchFn: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          location: { coordinates: { latitude: -26.9194, longitude: -49.0661 } },
        }),
      }),
    });
    expect(ok?.source).toBe("brasilapi");
    const fail = await geocodeAddress(address, {
      fetchFn: async () => {
        throw new Error("rede");
      },
    });
    expect(fail).toBeNull();
  });

  it("links de navegação por coordenada ou endereço", () => {
    const byPoint = navigationLinks(null, { latitude: -26.9, longitude: -49.06 });
    expect(byPoint?.googleMaps).toContain("destination=-26.9%2C-49.06");
    expect(byPoint?.waze).toContain("ll=-26.9%2C-49.06");
    expect(navigationLinks("Rua X, 1 - Centro", null)?.waze).toContain("q=Rua");
    expect(navigationLinks(null, null)).toBeNull();
  });

  it("checkout valida rua/número/bairro; schema aceita estruturado sem texto livre", () => {
    const errors = validateCheckoutFields({
      fulfillment: "delivery",
      name: "Ana",
      phone: "(47) 99999-1234",
      address: "",
      street: "Rua X",
      number: "",
      district: "",
    });
    expect(errors.number).toBeTruthy();
    expect(errors.district).toContain("taxa");
    const parsed = createOrderSchema.safeParse({
      tenantSlug: "cantina-teste",
      fulfillment: "delivery",
      customerName: "Ana",
      customerPhone: "(47) 99999-1234",
      deliveryStreet: "Rua X",
      deliveryNumber: "10",
      deliveryDistrict: "Centro",
      paymentMethod: "pix",
      idempotencyKey: "chave-teste-123",
      items: [
        {
          productId: "00000000-0000-4000-8000-000000000001",
          quantity: 1,
          addonOptionIds: [],
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});

describe("migration 0026 e privacidade", () => {
  it("RLS/grants/view pública e coordenada fora do acompanhamento", () => {
    const sql = read("supabase/migrations/0026_delivery_zonas_mapa.sql");
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("public_menu_delivery_zones");
    expect(sql).toContain("grant select, insert, update, delete on public.delivery_zones to authenticated");
    expect(sql).toContain("grant select, insert, update, delete on public.geocode_cache to service_role");
    const service = read("src/modules/orders/service.ts");
    expect(service).toContain("record.delivery_latitude = null");
    const map = read("src/modules/delivery/components/DeliveryMap.tsx");
    expect(map).toContain('await import("maplibre-gl")');
    expect(map).toContain("OpenStreetMap");
    expect(map).toContain("NEXT_PUBLIC_MAP_STYLE_URL");
  });
});
