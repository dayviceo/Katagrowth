/**
 * Referências Visuais Etapa 4 — PARTE A (base compartilhada).
 * Agrupamento puro (foto aprovada, mesa > área, reserva por número,
 * conferência) + asserções estáticas leves das peças visuais.
 * As telas que consomem isto são as partes seguintes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildOrderVisuals,
  EMPTY_ORDER_VISUALS,
  emptyOrderVisuals,
  itemPhotoUrl,
  placeVisualForOrder,
  toVisualCheckItems,
} from "@/modules/orders/order-visual";
import type { OrderItemRecord } from "@/modules/orders/types";

const urlFor = (path: string) => `https://exemplo.test/${path}`;

const areas = [
  { id: "a1", name: "Varanda", photo_path: "area-varanda.jpg" },
  { id: "a2", name: "Salão Interno", photo_path: null },
];

const tables = [
  { id: "t1", number: 1, label: "Perto da janela", area_id: "a1", photo_path: "mesa-1.jpg" },
  { id: "t2", number: 2, label: null, area_id: "a1", photo_path: null },
  { id: "t3", number: 3, label: "  ", area_id: "a2", photo_path: null },
  { id: "t4", number: 4, label: null, area_id: null, photo_path: null },
];

describe("buildOrderVisuals — foto do produto", () => {
  it("aprovada tem prioridade sobre sort_order e só a primeira entra", () => {
    const visuals = buildOrderVisuals([], [], [
      { product_id: "p1", storage_path: "oculta.jpg", approved: false, sort_order: 0 },
      { product_id: "p1", storage_path: "aprovada.jpg", approved: true, sort_order: 5 },
      { product_id: "p1", storage_path: "outra.jpg", approved: true, sort_order: 6 },
      { product_id: "p2", storage_path: "p2-b.jpg", approved: true, sort_order: 2 },
      { product_id: "p2", storage_path: "p2-a.jpg", approved: true, sort_order: 1 },
    ], urlFor);
    expect(visuals.productPhotos.get("p1")).toBe("https://exemplo.test/aprovada.jpg");
    expect(visuals.productPhotos.get("p2")).toBe("https://exemplo.test/p2-a.jpg");
    expect(visuals.productPhotos.size).toBe(2);
  });

  it("sem foto utilizável não inventa: url vazia é descartada", () => {
    const visuals = buildOrderVisuals([], [], [
      { product_id: "p1", storage_path: "sem-url.jpg", approved: true, sort_order: 0 },
    ], () => "");
    expect(visuals.productPhotos.has("p1")).toBe(false);
    expect(itemPhotoUrl({ product_id: "p1" }, visuals)).toBeNull();
    expect(itemPhotoUrl({ product_id: null }, visuals)).toBeNull();
  });
});

describe("buildOrderVisuals — foto do local", () => {
  it("foto da mesa ganha da foto da área; sem foto da mesa usa a da área", () => {
    const visuals = buildOrderVisuals(tables, areas, [], urlFor);
    expect(visuals.placesByTableId.get("t1")).toEqual({
      photoUrl: "https://exemplo.test/mesa-1.jpg",
      areaName: "Varanda",
      tableLabel: "Perto da janela",
    });
    expect(visuals.placesByTableId.get("t2")).toEqual({
      photoUrl: "https://exemplo.test/area-varanda.jpg",
      areaName: "Varanda",
      tableLabel: null,
    });
  });

  it("sem foto nenhuma é null honesto, com área/rótulo limpos", () => {
    const visuals = buildOrderVisuals(tables, areas, [], urlFor);
    expect(visuals.placesByTableId.get("t3")).toEqual({
      photoUrl: null,
      areaName: "Salão Interno",
      tableLabel: null,
    });
    expect(visuals.placesByTableId.get("t4")).toEqual({
      photoUrl: null,
      areaName: null,
      tableLabel: null,
    });
    // URL vazia (env ausente) também vira null, nunca <img src="">.
    const semUrl = buildOrderVisuals(tables, areas, [], () => "");
    expect(semUrl.placesByTableId.get("t1")?.photoUrl).toBeNull();
  });
});

describe("placeVisualForOrder", () => {
  const visuals = buildOrderVisuals(tables, areas, [], urlFor);

  it("table_id primeiro; número é reserva", () => {
    // id aponta t2, número aponta t1: o id vence.
    expect(
      placeVisualForOrder({ table_id: "t2", table_number: 1 }, visuals)?.photoUrl,
    ).toBe("https://exemplo.test/area-varanda.jpg");
    // Sem id, ou id de mesa removida: cai para o número.
    expect(
      placeVisualForOrder({ table_id: null, table_number: 1 }, visuals)?.tableLabel,
    ).toBe("Perto da janela");
    expect(
      placeVisualForOrder({ table_id: "removida", table_number: 1 }, visuals)?.tableLabel,
    ).toBe("Perto da janela");
  });

  it("pedido sem mesa ou mesa desconhecida é null", () => {
    expect(placeVisualForOrder({ table_id: null, table_number: null }, visuals)).toBeNull();
    expect(placeVisualForOrder({ table_id: null, table_number: 99 }, visuals)).toBeNull();
    expect(placeVisualForOrder({ table_id: "t1", table_number: 1 }, EMPTY_ORDER_VISUALS)).toBeNull();
  });
});

describe("toVisualCheckItems", () => {
  const visuals = buildOrderVisuals([], [], [
    { product_id: "p1", storage_path: "burger.jpg", approved: true, sort_order: 0 },
  ], urlFor);

  const item = (over: Partial<OrderItemRecord>): OrderItemRecord => ({
    id: "i1",
    order_id: "o1",
    product_id: "p1",
    product_name: "X-Burger",
    quantity: 2,
    unit_price_cents: 2590,
    note: null,
    addons: [],
    ...over,
  });

  it("monta foto, quantidade, adicionais e observação", () => {
    const [check] = toVisualCheckItems([
      item({
        note: "  sem cebola  ",
        addons: [
          { id: "ad1", addon_option_id: "ao1", addon_name: "Bacon", price_cents: 300 },
          { id: "ad2", addon_option_id: null, addon_name: null, price_cents: 0 },
        ],
      }),
    ], visuals);
    expect(check).toEqual({
      id: "i1",
      quantity: 2,
      name: "X-Burger",
      photoUrl: "https://exemplo.test/burger.jpg",
      addons: ["Bacon", "Adicional"],
      note: "sem cebola",
    });
  });

  it("nome ausente vira Item e sem foto é null", () => {
    const [check] = toVisualCheckItems([
      item({ product_id: null, product_name: null, note: "   " }),
    ], visuals);
    expect(check.name).toBe("Item");
    expect(check.photoUrl).toBeNull();
    expect(check.note).toBeNull();
  });
});

describe("EMPTY_ORDER_VISUALS / emptyOrderVisuals", () => {
  it("mapas vazios e fábrica devolve instâncias independentes", () => {
    expect(EMPTY_ORDER_VISUALS.productPhotos.size).toBe(0);
    expect(EMPTY_ORDER_VISUALS.placesByTableId.size).toBe(0);
    expect(EMPTY_ORDER_VISUALS.placesByTableNumber.size).toBe(0);
    const a = emptyOrderVisuals();
    a.productPhotos.set("p1", "x");
    expect(emptyOrderVisuals().productPhotos.size).toBe(0);
    expect(EMPTY_ORDER_VISUALS.productPhotos.size).toBe(0);
  });
});

describe("peças visuais (estático leve)", () => {
  const component = readFileSync(
    join(process.cwd(), "src/modules/orders/components/OrderVisuals.tsx"),
    "utf8",
  );
  const service = readFileSync(
    join(process.cwd(), "src/modules/orders/visual-service.ts"),
    "utf8",
  );

  it("PlacePhoto amplia na casca única, layer sheet, foco no fechar", () => {
    expect(component).toContain('"use client"');
    expect(component).toContain('from "@/components/ui/dialog"');
    expect(component).toContain('layer="sheet"');
    expect(component).toContain("initialFocusRef={closeRef}");
    expect(component).toContain("Ampliar foto do local");
  });

  it("miniaturas preguiçosas e placeholder honesto sem foto", () => {
    expect(component).toContain('loading="lazy"');
    expect(component).toContain("Sem foto do local");
    expect(component).toContain("ItemPlaceholder");
    // Tokens do design system, sem cor solta de texto/fundo.
    expect(component).toContain("var(--kg-text)");
    expect(component).toContain("var(--kg-muted)");
    // Nada de texto abaixo de 12px.
    expect(component).not.toMatch(/text-\[(?:[0-9]|1[01])px\]/);
  });

  it("conferência destaca adicionais e observação; faixa é compacta", () => {
    expect(component).toContain("export function ItemCheckList");
    expect(component).toContain("export function ItemThumbStrip");
    expect(component).toContain("+ {addon}");
    expect(component).toContain("Obs.: {item.note}");
    expect(component).toContain("{item.quantity}x {item.name}");
  });

  it("visual-service: foto é apoio, falha de leitura vira lista vazia", () => {
    expect(service).toContain("export async function loadOrderVisuals");
    expect(service).toContain("listTables(client, tenantId).catch(() => [])");
    expect(service).toContain("listServiceAreas(client, tenantId).catch(() => [])");
    expect(service).toContain("listTenantProductImages(client, tenantId).catch(() => [])");
    expect(service).toContain("publicImageUrl");
  });
});
