/**
 * dashboard - leitura enxuta do Dashboard do dia (Sprint 3, Parte A).
 * Cliente de sessao (RLS por tenant); tenant sempre da sessao.
 * Sem polling novo: sao consultas pontuais do carregamento da pagina,
 * com colunas minimas e tetos — nao mexem no polling leve do Sprint 1
 * (alerta global / orders-version continuam como estao).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { OPEN_ORDER_STATUSES, OPEN_ORDERS_LIMIT } from "@/modules/orders/polling";
import { parseOrderSettings } from "@/modules/orders/pricing";
import {
  dashboardPeriodRange,
  productsWithoutPhoto,
  startOfAppDayUtc,
  unlinkedAddonGroups,
  type DashboardFinanceEntry,
  type DashboardOrder,
  type DashboardPeriod,
  type PendencyFacts,
} from "./dashboard";

const ORDER_COLS =
  "id, short_code, status, fulfillment, table_number, customer_name, total_cents, delivery_fee_cents, created_at";

/** Teto da consulta "pedidos de hoje" (dia real cabe folgado). */
const TODAY_ORDERS_LIMIT = 5000;

export interface DashboardOrders {
  orders: DashboardOrder[];
  /** Total real de abertos agora (a lista em si tem teto). */
  openCount: number;
}

/**
 * Pedidos de hoje (fuso do app) + abertos agora, deduplicados.
 * Itens so dos concluidos de hoje (mais vendidos) — o resto da tela
 * nao precisa de itens. Lanca em erro: a pagina mostra o aviso
 * honesto em vez de numeros zerados inventados.
 */
export async function listDashboardOrders(
  client: SupabaseClient,
  tenantId: string,
  now: Date,
  period: DashboardPeriod = "today",
): Promise<DashboardOrders> {
  // Inicio do periodo no fuso do app: meia-noite de hoje deslocada
  // pelos dias entre hoje e o inicio do periodo.
  const { start, end } = dashboardPeriodRange(period, now);
  const todayKey = dashboardPeriodRange("today", now).start;
  const daysBack = Math.round(
    (Date.parse(`${todayKey}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000,
  );
  const dayStart = new Date(startOfAppDayUtc(now).getTime() - daysBack * 86400000).toISOString();
  void end;
  const [todayRes, openRes, openCountRes] = await Promise.all([
    client
      .from("orders")
      .select(ORDER_COLS)
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .gte("created_at", dayStart)
      .order("created_at", { ascending: true })
      .limit(TODAY_ORDERS_LIMIT),
    client
      .from("orders")
      .select(ORDER_COLS)
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .in("status", [...OPEN_ORDER_STATUSES])
      .order("created_at", { ascending: true })
      .limit(OPEN_ORDERS_LIMIT),
    client
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .in("status", [...OPEN_ORDER_STATUSES]),
  ]);
  if (todayRes.error) throw new Error(`Falha ao listar pedidos de hoje: ${todayRes.error.message}`);
  if (openRes.error) throw new Error(`Falha ao listar pedidos abertos: ${openRes.error.message}`);

  const byId = new Map<string, DashboardOrder>();
  for (const row of [...(todayRes.data ?? []), ...(openRes.data ?? [])]) {
    const order = row as Omit<DashboardOrder, "items">;
    if (!byId.has(order.id)) byId.set(order.id, { ...order, items: [] });
  }
  const orders = [...byId.values()];

  // Itens apenas dos concluidos do periodo (mais vendidos).
  const completedTodayIds = (todayRes.data ?? [])
    .filter((o) => (o as { status: string }).status === "completed")
    .map((o) => (o as { id: string }).id);
  if (completedTodayIds.length > 0) {
    const { data: items, error: itemsError } = await client
      .from("order_items")
      .select("id, order_id, product_name, quantity, unit_price_cents")
      .eq("tenant_id", tenantId)
      .in("order_id", completedTodayIds);
    if (itemsError) throw new Error(`Falha ao listar itens de hoje: ${itemsError.message}`);
    const itemRows = (items ?? []) as {
      id: string;
      order_id: string;
      product_name: string | null;
      quantity: number;
      unit_price_cents: number;
    }[];
    const { data: addons, error: addonsError } = itemRows.length
      ? await client
          .from("order_item_addons")
          .select("item_id, price_cents")
          .eq("tenant_id", tenantId)
          .in("item_id", itemRows.map((i) => i.id))
      : { data: [], error: null };
    if (addonsError) throw new Error(`Falha ao listar adicionais de hoje: ${addonsError.message}`);
    const addonsByItem = new Map<string, { price_cents: number }[]>();
    for (const addon of (addons ?? []) as { item_id: string; price_cents: number }[]) {
      const list = addonsByItem.get(addon.item_id) ?? [];
      list.push({ price_cents: addon.price_cents });
      addonsByItem.set(addon.item_id, list);
    }
    for (const item of itemRows) {
      byId.get(item.order_id)?.items.push({
        product_name: item.product_name,
        quantity: item.quantity,
        unit_price_cents: item.unit_price_cents,
        addons: addonsByItem.get(item.id) ?? [],
      });
    }
  }

  return {
    orders,
    openCount: openCountRes.error ? orders.filter((o) => o.status !== "completed" && o.status !== "cancelled").length : openCountRes.count ?? 0,
  };
}

/**
 * Fatos das pendencias. Cada consulta que falha vira `null`
 * (desconhecido) e a pendencia correspondente some da tela — nunca
 * afirmar problema sem confirmacao, nem derrubar o dashboard inteiro
 * por uma consulta secundaria.
 */
export async function getPendencyFacts(
  client: SupabaseClient,
  tenantId: string,
): Promise<PendencyFacts> {
  const [settingsRes, invitesRes, productsRes, imagesRes, groupsRes, linksRes] =
    await Promise.all([
      client
        .from("tenant_settings")
        .select("menu_options")
        .eq("tenant_id", tenantId)
        .limit(1)
        .maybeSingle(),
      client
        .from("tenant_members")
        .select("display_name, invited_email")
        .eq("tenant_id", tenantId)
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(50),
      client
        .from("products")
        .select("id, name")
        .eq("tenant_id", tenantId)
        .eq("is_available", true)
        .is("deleted_at", null)
        .order("name", { ascending: true })
        .limit(500),
      client
        .from("product_images")
        .select("product_id")
        .eq("tenant_id", tenantId)
        .is("deleted_at", null)
        .limit(2000),
      client
        .from("addon_groups")
        .select("id, name")
        .eq("tenant_id", tenantId)
        .is("deleted_at", null)
        .order("created_at", { ascending: true })
        .limit(200),
      client
        .from("product_addon_groups")
        .select("group_id")
        .eq("tenant_id", tenantId)
        .limit(2000),
    ]);

  return {
    // Sem linha de configuracao = padrao do sistema (aceitando),
    // igual a criacao de pedido; erro de consulta = desconhecido.
    acceptingOrders: settingsRes.error
      ? null
      : parseOrderSettings(
          (settingsRes.data as { menu_options?: unknown } | null)?.menu_options,
        ).accepting,
    pendingInvites: invitesRes.error
      ? null
      : ((invitesRes.data ?? []) as PendencyFacts["pendingInvites"]),
    productsWithoutPhoto:
      productsRes.error || imagesRes.error
        ? null
        : productsWithoutPhoto(
            (productsRes.data ?? []) as { id: string; name: string }[],
            ((imagesRes.data ?? []) as { product_id: string }[]).map((i) => i.product_id),
          ),
    unlinkedAddonGroups:
      groupsRes.error || linksRes.error
        ? null
        : unlinkedAddonGroups(
            (groupsRes.data ?? []) as { id: string; name: string }[],
            ((linksRes.data ?? []) as { group_id: string }[]).map((l) => l.group_id),
          ),
  };
}

/**
 * Lancamentos reais do Financeiro no periodo (custo/lucro do
 * dashboard). Erro vira lista vazia com flag: a tela avisa em vez
 * de inventar custo zero.
 */
export async function listDashboardFinanceEntries(
  client: SupabaseClient,
  tenantId: string,
  period: DashboardPeriod,
  now: Date,
): Promise<{ entries: DashboardFinanceEntry[]; failed: boolean }> {
  const { start, end } = dashboardPeriodRange(period, now);
  const { data, error } = await client
    .from("finance_entries")
    .select("kind, entry_date, amount_cents")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .gte("entry_date", start)
    .lte("entry_date", end)
    .limit(5000);
  if (error) return { entries: [], failed: true };
  return { entries: (data ?? []) as DashboardFinanceEntry[], failed: false };
}
