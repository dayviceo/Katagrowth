/**
 * orders - regras puras do FOOD ORDER (sem banco, sem Next).
 * Precificacao SEMPRE a partir das linhas do catálogo lidas do banco:
 * o cliente só manda ids. Transicoes de status seguem o enum real
 * received -> accepted -> preparing -> ready -> completed, com
 * cancelled possível antes da conclusao. "ready" (0020) dispara a
 * atribuição de garçom/entregador; preparing -> completed segue
 * aceito (pedidos antigos e conclusao direta sem passar por pronto).
 */
import {
  DEFAULT_ORDER_SETTINGS,
  type CartItemInput,
  type CatalogAddonGroupRow,
  type CatalogAddonOptionRow,
  type CatalogProductRow,
  type Fulfillment,
  type OrderSettings,
  type OrderStatus,
  type PricedOrder,
} from "@/modules/orders/types";

export class OrderValidationError extends Error {}

/** Le a configuração de pedidos de tenant_settings.menu_options.orders.
 * Qualquer valor inválido cai no padrão seguro (sem inventar taxa). */
export function parseOrderSettings(menuOptions: unknown): OrderSettings {
  const root = (menuOptions ?? {}) as Record<string, unknown>;
  const raw = (root.orders ?? {}) as Record<string, unknown>;
  const cents = (v: unknown, max: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
  const coordinate = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max && v !== 0 ? v : null;
  const originLatitude = coordinate(raw.originLatitude, -90, 90);
  const originLongitude = coordinate(raw.originLongitude, -180, 180);
  return {
    accepting: typeof raw.accepting === "boolean" ? raw.accepting : DEFAULT_ORDER_SETTINGS.accepting,
    deliveryFeeCents: cents(raw.deliveryFeeCents, 100_000),
    minOrderCents: cents(raw.minOrderCents, 1_000_000),
    etaMinutes:
      typeof raw.etaMinutes === "number" && Number.isInteger(raw.etaMinutes) && raw.etaMinutes >= 1 && raw.etaMinutes <= 600
        ? raw.etaMinutes
        : null,
    deliveryFallback: raw.deliveryFallback === "block" ? "block" : "default_fee",
    // Coordenada só vale em par; metade cadastrada = nenhuma.
    originLatitude: originLatitude !== null && originLongitude !== null ? originLatitude : null,
    originLongitude: originLatitude !== null && originLongitude !== null ? originLongitude : null,
  };
}

export function orderSettingsToMenuOptions(
  menuOptions: Record<string, unknown> | null | undefined,
  settings: OrderSettings,
): Record<string, unknown> {
  return { ...(menuOptions ?? {}), orders: { ...settings } };
}

export interface CatalogSnapshot {
  products: CatalogProductRow[];
  groups: CatalogAddonGroupRow[];
  options: CatalogAddonOptionRow[];
  /** Vinculos produto -> grupos permitidos. */
  productGroupIds: Map<string, Set<string>>;
}

/**
 * Valida o carrinho contra o catálogo DO TENANT e precifica.
 * Recusa: produto de outro tenant/inexistente/removido/indisponível,
 * adicional de outro tenant/indisponível/fora dos grupos do produto,
 * grupo obrigatório sem escolha, escolhas acima do máximo do grupo.
 */
/** Termos de entrega resolvidos no servidor (zona 0026). */
export interface DeliveryTerms {
  feeCents: number;
  minOrderCents: number;
}

export function priceCart(
  tenantId: string,
  items: CartItemInput[],
  catalog: CatalogSnapshot,
  fulfillment: Fulfillment,
  settings: OrderSettings,
  deliveryTerms?: DeliveryTerms,
): PricedOrder {
  if (!settings.accepting) {
    throw new OrderValidationError("O restaurante não está aceitando pedidos no momento.");
  }
  const productById = new Map(catalog.products.map((p) => [p.id, p]));
  const groupById = new Map(catalog.groups.map((g) => [g.id, g]));
  const optionById = new Map(catalog.options.map((o) => [o.id, o]));

  const pricedItems = items.map((item) => {
    const product = productById.get(item.productId);
    if (!product || product.tenant_id !== tenantId || product.deleted_at) {
      throw new OrderValidationError("Um item do carrinho não pertence a este restaurante.");
    }
    if (!product.is_available) {
      throw new OrderValidationError(`"${product.name}" está indisponível no momento.`);
    }
    const allowedGroups = catalog.productGroupIds.get(product.id) ?? new Set<string>();
    const chosenByGroup = new Map<string, CatalogAddonOptionRow[]>();
    const seen = new Set<string>();
    for (const optionId of item.addonOptionIds) {
      if (seen.has(optionId)) continue;
      seen.add(optionId);
      const option = optionById.get(optionId);
      if (!option || option.tenant_id !== tenantId || option.deleted_at) {
        throw new OrderValidationError("Um adicional do carrinho não pertence a este restaurante.");
      }
      if (!option.is_available) {
        throw new OrderValidationError(`O adicional "${option.name}" está indisponível.`);
      }
      if (!allowedGroups.has(option.group_id)) {
        throw new OrderValidationError(`O adicional "${option.name}" não vale para "${product.name}".`);
      }
      const list = chosenByGroup.get(option.group_id) ?? [];
      list.push(option);
      chosenByGroup.set(option.group_id, list);
    }
    for (const groupId of allowedGroups) {
      const group = groupById.get(groupId);
      if (!group || group.tenant_id !== tenantId || group.deleted_at) continue;
      const chosen = chosenByGroup.get(groupId)?.length ?? 0;
      const min = group.is_required ? Math.max(1, group.min_choices) : group.min_choices;
      if (chosen < min) {
        throw new OrderValidationError(`Escolha ${min} opção(oes) em "${group.name}" para "${product.name}".`);
      }
      if (chosen > group.max_choices) {
        throw new OrderValidationError(`No máximo ${group.max_choices} opção(oes) em "${group.name}".`);
      }
    }
    const addons = [...chosenByGroup.values()].flat().map((o) => ({
      optionId: o.id,
      name: o.name,
      priceCents: o.extra_price_cents,
    }));
    const unitTotal = product.price_cents + addons.reduce((n, a) => n + a.priceCents, 0);
    return {
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitPriceCents: product.price_cents,
      note: item.note,
      addons,
      lineTotalCents: unitTotal * item.quantity,
    };
  });

  const subtotalCents = pricedItems.reduce((n, i) => n + i.lineTotalCents, 0);
  // Mínimo: o maior entre o geral e o da zona (zona nunca afrouxa o geral).
  const minOrderCents =
    fulfillment === "delivery" && deliveryTerms
      ? Math.max(settings.minOrderCents, deliveryTerms.minOrderCents)
      : settings.minOrderCents;
  if (minOrderCents > 0 && subtotalCents < minOrderCents) {
    throw new OrderValidationError(
      fulfillment === "delivery" && deliveryTerms && deliveryTerms.minOrderCents > settings.minOrderCents
        ? "O pedido está abaixo do valor mínimo para o seu bairro."
        : "O pedido está abaixo do valor mínimo do restaurante.",
    );
  }
  const deliveryFeeCents =
    fulfillment === "delivery" ? (deliveryTerms?.feeCents ?? settings.deliveryFeeCents) : 0;
  return { items: pricedItems, subtotalCents, deliveryFeeCents, totalCents: subtotalCents + deliveryFeeCents };
}

/** QR de mesa válido: destino mesa, mesmo tenant, não deletado, mesa ativa. */
export function validateTableQr(
  tenantId: string,
  qr: { tenant_id: string; destination: string; table_id: string | null; deleted_at: string | null } | null,
  table: { id: string; tenant_id: string; number: number; deleted_at: string | null } | null,
): { tableId: string; tableNumber: number } {
  if (!qr || qr.tenant_id !== tenantId || qr.destination !== "table" || qr.deleted_at || !qr.table_id) {
    throw new OrderValidationError("QR Code de mesa inválido. Escaneie o código da sua mesa.");
  }
  if (!table || table.id !== qr.table_id || table.tenant_id !== tenantId || table.deleted_at) {
    throw new OrderValidationError("Esta mesa não está ativa. Chame o atendimento.");
  }
  return { tableId: table.id, tableNumber: table.number };
}

/** Mesa escolhida manualmente no checkout (sem QR): precisa existir,
 * ser do tenant e estar ativa. O pedido fica marcado "manual" para o
 * restaurante conferir no salão — diferente do QR, nada prova que o
 * cliente esta mesmo naquela mesa. */
export function validateManualTable(
  tenantId: string,
  table: { id: string; tenant_id: string; number: number; deleted_at: string | null } | null,
): { tableId: string; tableNumber: number } {
  if (!table || table.tenant_id !== tenantId || table.deleted_at) {
    throw new OrderValidationError("Escolha uma mesa válida da lista ou escaneie o QR Code da mesa.");
  }
  return { tableId: table.id, tableNumber: table.number };
}

/* ---------------- transicoes de status ---------------- */

export const NEXT_ORDER_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  received: "accepted",
  accepted: "preparing",
  preparing: "ready",
  ready: "completed",
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  if (to === "cancelled") {
    return from === "received" || from === "accepted" || from === "preparing" || from === "ready";
  }
  // Compatibilidade: concluir direto do preparo (pedido antigo, dono
  // entregando ele mesmo, retirada entregue sem marcar pronto).
  if (from === "preparing" && to === "completed") return true;
  return NEXT_ORDER_STATUS[from] === to;
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransitionOrder(from, to)) {
    throw new OrderValidationError(`Não é possível mudar o pedido de "${from}" para "${to}".`);
  }
}

/** Codigo curto exibido ao cliente/restaurante (ex.: KG-7F3K). */
export function makeShortCode(random: () => number = Math.random): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += alphabet[Math.floor(random() * alphabet.length) % alphabet.length];
  return `KG-${code}`;
}

/** Token público de acompanhamento: 32 hex de UUID (não adivinhavel). */
export function makePublicToken(): string {
  return crypto.randomUUID().replace(/-/g, "");
}
