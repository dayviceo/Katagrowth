/**
 * finance - serviço do Financeiro do Manager (2026-12-15).
 * Cliente de sessão (RLS por tenant). Tenant sempre da sessão.
 * Lancamentos manuais em finance_entries; meta em finance_settings
 * (migration 0018). Pedidos lidos das tabelas reais de pedidos.
 */
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type FinanceEntry, type FinanceOrder } from "./calc";
import { chunkIds, fetchAllPages, type PageResult } from "@/lib/supabase/paginate";

export const financeEntrySchema = z
  .object({
    kind: z.enum(["expense", "income"]),
    entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "data inválida"),
    description: z.string().trim().min(1, "descrição obrigatória").max(160),
    category: z.string().min(1),
    amount_cents: z.number().int().positive("valor precisa ser maior que zero").max(100_000_000),
    // Contas a pagar/receber (0025): vencimento opcional (padrao =
    // entry_date) e realizado em opcional — null = previsto/aberto,
    // ISO = pago/recebido, ausente = realizado na data do lancamento.
    due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "vencimento inválido").optional(),
    paid_at: z.string().datetime().nullable().optional(),
  })
  .refine(
    (v) =>
      v.kind === "expense"
        ? (EXPENSE_CATEGORIES as readonly string[]).includes(v.category)
        : (INCOME_CATEGORIES as readonly string[]).includes(v.category),
    { message: "categoria não combina com o tipo de lançamento" },
  );
export type FinanceEntryInput = z.infer<typeof financeEntrySchema>;

const ENTRY_COLS = "id, kind, entry_date, due_date, paid_at, description, category, amount_cents, created_at";

/**
 * Padroes das contas a pagar/receber (0025): sem vencimento informado,
 * vence na data do lancamento; sem paid_at informado, conta como
 * realizado ao meio-dia UTC da data do lancamento (meio-dia nunca vira
 * o dia por fuso). paid_at null explicito = previsto/aberto.
 */
function normalizeEntry(input: FinanceEntryInput) {
  const parsed = financeEntrySchema.parse(input);
  return {
    ...parsed,
    due_date: parsed.due_date ?? parsed.entry_date,
    paid_at: parsed.paid_at === undefined ? `${parsed.entry_date}T12:00:00.000Z` : parsed.paid_at,
  };
}

export interface FinanceDateRange { start: string; end: string }

/**
 * Pedidos do intervalo de datas (fuso do app) com itens, SEM teto:
 * paginação exaustiva (P0 2026-12-17). Antes: últimos 40 dias e
 * o teto de 2.000 truncava a receita em silêncio. A janela UTC é
 * folgada em 1 dia dos dois lados; o filtro fino por dia continua
 * no calc (spDateKey), então nada entra nem sai errado.
 */
export async function listFinanceOrders(
  client: SupabaseClient,
  tenantId: string,
  range: FinanceDateRange,
): Promise<FinanceOrder[]> {
  const since = new Date(Date.parse(`${range.start}T00:00:00Z`) - 86400000).toISOString();
  const until = new Date(Date.parse(`${range.end}T00:00:00Z`) + 2 * 86400000).toISOString();
  const selectOrders = (columns: string) =>
    fetchAllPages<Omit<FinanceOrder, "items">>((from, to) =>
      client
        .from("orders")
        .select(columns)
        .eq("tenant_id", tenantId)
        .is("deleted_at", null)
        .gte("created_at", since)
        .lt("created_at", until)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to) as PromiseLike<PageResult<Omit<FinanceOrder, "items">>>,
    );
  const orders = await selectOrders(
    "id, short_code, status, fulfillment, total_cents, discount_cents, coupon_code, payment_method, created_at",
  ).catch(async (e: Error) => {
    // Deploy antes da 0027: sem colunas de cupom, lê o formato antigo.
    if (!/discount_cents|coupon_code/.test(e.message)) {
      throw new Error(`Falha ao listar pedidos do financeiro: ${e.message}`);
    }
    return selectOrders(
      "id, short_code, status, fulfillment, total_cents, payment_method, created_at",
    ).catch((legacyError: Error) => {
      throw new Error(`Falha ao listar pedidos do financeiro: ${legacyError.message}`);
    });
  });
  if (orders.length === 0) return [];
  const itemRows: { id: string; order_id: string; product_id: string | null; product_name: string | null; quantity: number; unit_price_cents: number }[] = [];
  for (const ids of chunkIds(orders.map((o) => o.id))) {
    itemRows.push(
      ...(await fetchAllPages((from, to) =>
        client
          .from("order_items")
          .select("id, order_id, product_id, product_name, quantity, unit_price_cents")
          .eq("tenant_id", tenantId)
          .in("order_id", ids)
          .order("id", { ascending: true })
          .range(from, to),
      ).catch((e: Error) => {
        throw new Error(`Falha ao listar itens do financeiro: ${e.message}`);
      })),
    );
  }
  const addonsByItem = new Map<string, { price_cents: number }[]>();
  for (const ids of chunkIds(itemRows.map((i) => i.id))) {
    const addons = await fetchAllPages<{ item_id: string; price_cents: number }>((from, to) =>
      client
        .from("order_item_addons")
        .select("item_id, price_cents")
        .eq("tenant_id", tenantId)
        .in("item_id", ids)
        .order("item_id", { ascending: true })
        .range(from, to),
    ).catch((e: Error) => {
      throw new Error(`Falha ao listar adicionais do financeiro: ${e.message}`);
    });
    for (const a of addons) {
      const list = addonsByItem.get(a.item_id) ?? [];
      list.push({ price_cents: a.price_cents });
      addonsByItem.set(a.item_id, list);
    }
  }
  const itemsByOrder = new Map<string, FinanceOrder["items"]>();
  for (const item of itemRows) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push({
      product_id: item.product_id,
      product_name: item.product_name,
      quantity: item.quantity,
      unit_price_cents: item.unit_price_cents,
      addons: addonsByItem.get(item.id) ?? [],
    });
    itemsByOrder.set(item.order_id, list);
  }
  return orders.map((o) => ({ ...o, items: itemsByOrder.get(o.id) ?? [] }));
}

/** Lançamentos do intervalo, sem teto (paginação exaustiva). */
export async function listFinanceEntries(
  client: SupabaseClient,
  tenantId: string,
  range: FinanceDateRange,
): Promise<FinanceEntry[]> {
  return fetchAllPages<FinanceEntry>((from, to) =>
    client
      .from("finance_entries")
      .select(ENTRY_COLS)
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .gte("entry_date", range.start)
      .lte("entry_date", range.end)
      .order("entry_date", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to),
  ).catch((e: Error) => {
    throw new Error(`Falha ao listar lançamentos: ${e.message}`);
  });
}

export async function createFinanceEntry(
  client: SupabaseClient,
  tenantId: string,
  createdBy: string,
  input: FinanceEntryInput,
): Promise<FinanceEntry> {
  const parsed = normalizeEntry(input);
  const { data, error } = await client
    .from("finance_entries")
    .insert({ tenant_id: tenantId, created_by: createdBy, ...parsed })
    .select(ENTRY_COLS)
    .single();
  if (error) throw new Error(`Falha ao criar lançamento: ${error.message}`);
  return data as FinanceEntry;
}

export async function updateFinanceEntry(
  client: SupabaseClient,
  tenantId: string,
  id: string,
  input: FinanceEntryInput,
): Promise<void> {
  const parsed = normalizeEntry(input);
  const { error } = await client
    .from("finance_entries")
    .update(parsed)
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao editar lançamento: ${error.message}`);
}

export async function deleteFinanceEntry(client: SupabaseClient, tenantId: string, id: string): Promise<void> {
  const { error } = await client
    .from("finance_entries")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao excluir lançamento: ${error.message}`);
}

export async function getMonthlyGoal(client: SupabaseClient, tenantId: string): Promise<number | null> {
  const { data, error } = await client
    .from("finance_settings")
    .select("monthly_goal_cents")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) throw new Error(`Falha ao buscar meta mensal: ${error.message}`);
  return (data?.monthly_goal_cents as number | null) ?? null;
}

/** Custos atuais por produto (P1) + limiar de margem baixa. */
export async function listProductCosts(
  client: SupabaseClient, tenantId: string,
): Promise<Map<string, number | null>> {
  const rows = await fetchAllPages<{ id: string; cost_cents: number | null }>((from, to) =>
    client.from("products").select("id, cost_cents")
      .eq("tenant_id", tenantId).is("deleted_at", null)
      .order("id", { ascending: true }).range(from, to),
  ).catch((e: Error) => { throw new Error(`Falha ao listar custos: ${e.message}`); });
  return new Map(rows.map((r) => [r.id, r.cost_cents]));
}

export async function getLowMarginThreshold(client: SupabaseClient, tenantId: string): Promise<number> {
  const { data, error } = await client
    .from("finance_settings").select("low_margin_threshold_percent")
    .eq("tenant_id", tenantId).maybeSingle();
  if (error) throw new Error(`Falha ao buscar limiar de margem: ${error.message}`);
  return (data?.low_margin_threshold_percent as number | undefined) ?? 20;
}

export async function setLowMarginThreshold(
  client: SupabaseClient, tenantId: string, percent: number,
): Promise<void> {
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new Error("Limiar precisa ser um número inteiro entre 0 e 100.");
  }
  const { error } = await client
    .from("finance_settings")
    .upsert({ tenant_id: tenantId, low_margin_threshold_percent: percent }, { onConflict: "tenant_id" });
  if (error) throw new Error(`Falha ao salvar limiar de margem: ${error.message}`);
}

export async function setMonthlyGoal(
  client: SupabaseClient,
  tenantId: string,
  goalCents: number | null,
): Promise<void> {
  const { error } = await client
    .from("finance_settings")
    .upsert({ tenant_id: tenantId, monthly_goal_cents: goalCents }, { onConflict: "tenant_id" });
  if (error) throw new Error(`Falha ao salvar meta mensal: ${error.message}`);
}

/**
 * Fluxo de caixa 30 dias (0025): abertos (paid_at null) com vencimento
 * ate `untilDue` — inclui vencidos antigos, sem limite inferior.
 * Ordenado por vencimento; paginacao exaustiva sem teto.
 */
export async function listPendingEntries(
  client: SupabaseClient,
  tenantId: string,
  untilDue: string,
): Promise<FinanceEntry[]> {
  return fetchAllPages<FinanceEntry>((from, to) =>
    client
      .from("finance_entries")
      .select(ENTRY_COLS)
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .is("paid_at", null)
      .lte("due_date", untilDue)
      .order("due_date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  ).catch((e: Error) => {
    throw new Error(`Falha ao listar contas a pagar/receber: ${e.message}`);
  });
}

/**
 * Saldo dos lancamentos REALIZADOS de todo o historico (pagos/recebidos):
 * receitas pagas menos despesas pagas, em centavos. Base do saldo
 * realizado atual do fluxo projetado — nunca inclui previsto.
 */
export async function listRealizedEntriesNetCents(
  client: SupabaseClient,
  tenantId: string,
): Promise<number> {
  const rows = await fetchAllPages<{ kind: string; amount_cents: number }>((from, to) =>
    client
      .from("finance_entries")
      .select("kind, amount_cents")
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .not("paid_at", "is", null)
      .order("id", { ascending: true })
      .range(from, to),
  ).catch((e: Error) => {
    throw new Error(`Falha ao somar lançamentos realizados: ${e.message}`);
  });
  return rows.reduce((n, r) => n + (r.kind === "income" ? r.amount_cents : -r.amount_cents), 0);
}

/**
 * Receita de pedidos CONCLUIDOS de todo o historico (centavos), leitura
 * enxuta sem itens — outra metade do saldo realizado atual do fluxo.
 */
export async function listCompletedOrdersTotalCents(
  client: SupabaseClient,
  tenantId: string,
): Promise<number> {
  const rows = await fetchAllPages<{ total_cents: number }>((from, to) =>
    client
      .from("orders")
      .select("total_cents")
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .eq("status", "completed")
      .order("id", { ascending: true })
      .range(from, to),
  ).catch((e: Error) => {
    throw new Error(`Falha ao somar pedidos concluídos: ${e.message}`);
  });
  return rows.reduce((n, r) => n + r.total_cents, 0);
}
