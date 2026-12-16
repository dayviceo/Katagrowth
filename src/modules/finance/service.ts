/**
 * finance - servico do Financeiro do Manager (2026-12-15).
 * Cliente de sessao (RLS por tenant). Tenant sempre da sessao.
 * Lancamentos manuais em finance_entries; meta em finance_settings
 * (migration 0018). Pedidos lidos das tabelas reais de pedidos.
 */
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type FinanceEntry, type FinanceOrder } from "./calc";

export const financeEntrySchema = z
  .object({
    kind: z.enum(["expense", "income"]),
    entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "data invalida"),
    description: z.string().trim().min(1, "descricao obrigatoria").max(160),
    category: z.string().min(1),
    amount_cents: z.number().int().positive("valor precisa ser maior que zero").max(100_000_000),
  })
  .refine(
    (v) =>
      v.kind === "expense"
        ? (EXPENSE_CATEGORIES as readonly string[]).includes(v.category)
        : (INCOME_CATEGORIES as readonly string[]).includes(v.category),
    { message: "categoria nao combina com o tipo de lancamento" },
  );
export type FinanceEntryInput = z.infer<typeof financeEntrySchema>;

const ENTRY_COLS = "id, kind, entry_date, description, category, amount_cents, created_at";

/** Pedidos dos ultimos ~40 dias com itens (filtro fino e no calc). */
export async function listFinanceOrders(client: SupabaseClient, tenantId: string): Promise<FinanceOrder[]> {
  const since = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await client
    .from("orders")
    .select("id, status, fulfillment, total_cents, created_at")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw new Error(`Falha ao listar pedidos do financeiro: ${error.message}`);
  const orders = (data ?? []) as Omit<FinanceOrder, "items">[];
  if (orders.length === 0) return [];
  const { data: items, error: itemsError } = await client
    .from("order_items")
    .select("id, order_id, product_name, quantity, unit_price_cents")
    .eq("tenant_id", tenantId)
    .in("order_id", orders.map((o) => o.id));
  if (itemsError) throw new Error(`Falha ao listar itens do financeiro: ${itemsError.message}`);
  const itemRows = (items ?? []) as {
    id: string; order_id: string; product_name: string | null; quantity: number; unit_price_cents: number;
  }[];
  const { data: addons, error: addonsError } = itemRows.length
    ? await client
        .from("order_item_addons")
        .select("item_id, price_cents")
        .eq("tenant_id", tenantId)
        .in("item_id", itemRows.map((i) => i.id))
    : { data: [], error: null };
  if (addonsError) throw new Error(`Falha ao listar adicionais do financeiro: ${addonsError.message}`);
  const addonsByItem = new Map<string, { price_cents: number }[]>();
  for (const a of (addons ?? []) as { item_id: string; price_cents: number }[]) {
    const list = addonsByItem.get(a.item_id) ?? [];
    list.push({ price_cents: a.price_cents });
    addonsByItem.set(a.item_id, list);
  }
  const itemsByOrder = new Map<string, FinanceOrder["items"]>();
  for (const item of itemRows) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push({
      product_name: item.product_name,
      quantity: item.quantity,
      unit_price_cents: item.unit_price_cents,
      addons: addonsByItem.get(item.id) ?? [],
    });
    itemsByOrder.set(item.order_id, list);
  }
  return orders.map((o) => ({ ...o, items: itemsByOrder.get(o.id) ?? [] }));
}

export async function listFinanceEntries(client: SupabaseClient, tenantId: string): Promise<FinanceEntry[]> {
  const since = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await client
    .from("finance_entries")
    .select(ENTRY_COLS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .gte("entry_date", since)
    .order("entry_date", { ascending: false })
    .limit(1000);
  if (error) throw new Error(`Falha ao listar lancamentos: ${error.message}`);
  return (data ?? []) as FinanceEntry[];
}

export async function createFinanceEntry(
  client: SupabaseClient,
  tenantId: string,
  createdBy: string,
  input: FinanceEntryInput,
): Promise<FinanceEntry> {
  const parsed = financeEntrySchema.parse(input);
  const { data, error } = await client
    .from("finance_entries")
    .insert({ tenant_id: tenantId, created_by: createdBy, ...parsed })
    .select(ENTRY_COLS)
    .single();
  if (error) throw new Error(`Falha ao criar lancamento: ${error.message}`);
  return data as FinanceEntry;
}

export async function updateFinanceEntry(
  client: SupabaseClient,
  tenantId: string,
  id: string,
  input: FinanceEntryInput,
): Promise<void> {
  const parsed = financeEntrySchema.parse(input);
  const { error } = await client
    .from("finance_entries")
    .update(parsed)
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao editar lancamento: ${error.message}`);
}

export async function deleteFinanceEntry(client: SupabaseClient, tenantId: string, id: string): Promise<void> {
  const { error } = await client
    .from("finance_entries")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao excluir lancamento: ${error.message}`);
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
