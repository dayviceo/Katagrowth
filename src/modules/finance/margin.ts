/**
 * finance/margin - custo e margem por prato (P1 2026-12-17).
 * Custo null = nao cadastrado: margem nao existe e nada e inventado.
 * CMV do periodo usa o custo ATUAL cadastrado (nao congelado no
 * pedido) e sempre mostra a cobertura: que fatia da receita de itens
 * tem custo conhecido.
 */
export interface DishMargin {
  marginCents: number;
  marginPercent: number | null; // null se preco 0
  state: "ok" | "low" | "negative";
}

export function dishMargin(
  priceCents: number,
  costCents: number | null | undefined,
  thresholdPercent: number,
): DishMargin | null {
  if (costCents === null || costCents === undefined) return null;
  const marginCents = priceCents - costCents;
  const marginPercent =
    priceCents > 0 ? Math.round((marginCents / priceCents) * 1000) / 10 : null;
  const state =
    marginCents < 0 ? "negative" : marginPercent !== null && marginPercent < thresholdPercent ? "low" : "ok";
  return { marginCents, marginPercent, state };
}

export interface CmvItem {
  product_id?: string | null;
  quantity: number;
  unit_price_cents: number;
  addons: { price_cents: number }[];
}
export interface CmvSummary {
  /** Custo conhecido dos itens vendidos (concluidos). */
  knownCostCents: number;
  /** Receita dos itens COM custo conhecido. */
  coveredRevenueCents: number;
  /** Receita de todos os itens (sem taxa de entrega). */
  itemsRevenueCents: number;
  /** % da receita de itens com custo conhecido (null sem itens). */
  coveragePercent: number | null;
  /** CMV % sobre a receita coberta (null sem cobertura). */
  cmvPercent: number | null;
  itemsWithCost: number;
  itemsTotal: number;
}

export function summarizeCmv(
  orders: { status: string; items: CmvItem[] }[],
  costByProductId: Map<string, number | null>,
): CmvSummary {
  let knownCostCents = 0, coveredRevenueCents = 0, itemsRevenueCents = 0;
  let itemsWithCost = 0, itemsTotal = 0;
  for (const o of orders) {
    if (o.status !== "completed") continue;
    for (const item of o.items) {
      const line = (item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity;
      itemsRevenueCents += line;
      itemsTotal += item.quantity;
      const cost = item.product_id ? costByProductId.get(item.product_id) : undefined;
      if (cost !== null && cost !== undefined) {
        knownCostCents += cost * item.quantity;
        coveredRevenueCents += line;
        itemsWithCost += item.quantity;
      }
    }
  }
  return {
    knownCostCents, coveredRevenueCents, itemsRevenueCents,
    coveragePercent: itemsRevenueCents > 0 ? Math.round((coveredRevenueCents / itemsRevenueCents) * 1000) / 10 : null,
    cmvPercent: coveredRevenueCents > 0 ? Math.round((knownCostCents / coveredRevenueCents) * 1000) / 10 : null,
    itemsWithCost, itemsTotal,
  };
}
