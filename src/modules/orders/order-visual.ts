/**
 * orders/order-visual — Referências Visuais Etapa 4 (base compartilhada).
 *
 * Agrupa, num único objeto puro e client-safe, o material visual que
 * garçom/balcão/alerta usam para conferir um pedido: foto real de cada
 * produto e foto real do local (mesa, senão a área dela). A página
 * busca os dados (visual-service) e as telas só consultam os mapas.
 *
 * Honestidade visual: sem foto cadastrada o resultado é null — nunca
 * foto falsa, nunca foto de outro produto/mesa. URL vazia (ex.: env
 * pública ausente) também vira null.
 */
import type { ProductImage } from "@/modules/catalog/types";
import type { OrderItemRecord } from "@/modules/orders/types";
import type { RestaurantTable, ServiceArea } from "@/modules/qr/types";

/** Foto e identificação do local de uma mesa. */
export interface PlaceVisual {
  /** Foto da mesa; sem ela, a foto da área; sem nenhuma, null. */
  photoUrl: string | null;
  /** Nome da área ligada à mesa; null sem área. */
  areaName: string | null;
  /** Rótulo cadastrado da mesa; null sem rótulo. */
  tableLabel: string | null;
}

export interface OrderVisuals {
  /** product_id -> URL da primeira foto (aprovada primeiro). */
  productPhotos: Map<string, string>;
  /** table_id -> visual do local (caminho principal). */
  placesByTableId: Map<string, PlaceVisual>;
  /** número da mesa -> visual do local (reserva p/ pedidos antigos). */
  placesByTableNumber: Map<number, PlaceVisual>;
}

/**
 * Fábrica de visuais vazios: cada chamada devolve mapas NOVOS.
 * Prefira isto quando o resultado puder ser preenchido depois.
 */
export function emptyOrderVisuals(): OrderVisuals {
  return {
    productPhotos: new Map(),
    placesByTableId: new Map(),
    placesByTableNumber: new Map(),
  };
}

/**
 * Visuais vazios compartilhados, só para LEITURA (fallback de tela sem
 * dados). NUNCA mute estes mapas: eles são a mesma instância para todo
 * mundo. Para montar/preencher, use buildOrderVisuals ou
 * emptyOrderVisuals().
 */
export const EMPTY_ORDER_VISUALS: OrderVisuals = emptyOrderVisuals();

function resolveUrl(
  storagePath: string | null | undefined,
  urlFor: (path: string) => string,
): string | null {
  const path = storagePath?.trim();
  if (!path) return null;
  const url = urlFor(path)?.trim();
  return url || null;
}

export function buildOrderVisuals(
  tables: Pick<RestaurantTable, "id" | "number" | "label" | "area_id" | "photo_path">[],
  areas: Pick<ServiceArea, "id" | "name" | "photo_path">[],
  images: Pick<ProductImage, "product_id" | "storage_path" | "approved" | "sort_order">[],
  urlFor: (path: string) => string,
): OrderVisuals {
  const visuals = emptyOrderVisuals();

  // Foto do produto: aprovada (visível no cardápio) primeiro, depois a
  // ordem cadastrada; só a primeira utilizável vira referência.
  const sortedImages = [...images].sort(
    (a, b) =>
      Number(b.approved) - Number(a.approved) || a.sort_order - b.sort_order,
  );
  for (const image of sortedImages) {
    if (visuals.productPhotos.has(image.product_id)) continue;
    const url = resolveUrl(image.storage_path, urlFor);
    if (url) visuals.productPhotos.set(image.product_id, url);
  }

  const areasById = new Map(areas.map((area) => [area.id, area]));
  for (const table of tables) {
    const area = table.area_id ? areasById.get(table.area_id) : undefined;
    const place: PlaceVisual = {
      // Foto própria da mesa ganha da foto da área.
      photoUrl:
        resolveUrl(table.photo_path, urlFor) ??
        resolveUrl(area?.photo_path, urlFor),
      areaName: area?.name.trim() || null,
      tableLabel: table.label?.trim() || null,
    };
    visuals.placesByTableId.set(table.id, place);
    // Número duplicado não deveria existir; a primeira mesa vence para
    // a reserva ser determinística.
    if (!visuals.placesByTableNumber.has(table.number)) {
      visuals.placesByTableNumber.set(table.number, place);
    }
  }

  return visuals;
}

/**
 * Visual do local de um pedido: table_id primeiro (exato); o número é
 * reserva para pedidos sem table_id ou de mesa já removida. Pedido sem
 * mesa (delivery/retirada) ou mesa desconhecida -> null.
 */
export function placeVisualForOrder(
  order: { table_id: string | null; table_number: number | null },
  visuals: OrderVisuals,
): PlaceVisual | null {
  if (order.table_id) {
    const byId = visuals.placesByTableId.get(order.table_id);
    if (byId) return byId;
  }
  if (order.table_number !== null) {
    return visuals.placesByTableNumber.get(order.table_number) ?? null;
  }
  return null;
}

/** Foto do produto de um item; item sem produto/foto -> null. */
export function itemPhotoUrl(
  item: { product_id: string | null },
  visuals: OrderVisuals,
): string | null {
  if (!item.product_id) return null;
  return visuals.productPhotos.get(item.product_id) ?? null;
}

/** Item pronto para conferência visual (balcão/garçom/alerta). */
export interface VisualCheckItem {
  id: string;
  quantity: number;
  name: string;
  photoUrl: string | null;
  addons: string[];
  note: string | null;
}

export function toVisualCheckItems(
  items: OrderItemRecord[],
  visuals: OrderVisuals,
): VisualCheckItem[] {
  return items.map((item) => ({
    id: item.id,
    quantity: item.quantity,
    name: item.product_name?.trim() || "Item",
    photoUrl: itemPhotoUrl(item, visuals),
    addons: item.addons.map((addon) => addon.addon_name?.trim() || "Adicional"),
    note: item.note?.trim() || null,
  }));
}
