/**
 * orders - servico de dominio do FOOD ORDER.
 * Criacao de pedido: SOMENTE no servidor, com service_role, depois de
 * validar tenant ativo, catalogo do tenant e precos do banco
 * (pricing.ts). O anon nunca acessa as tabelas de pedidos.
 * Manager: cliente de sessao do membro (RLS restringe ao tenant).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  OrderValidationError,
  assertOrderTransition,
  makePublicToken,
  makeShortCode,
  parseOrderSettings,
  priceCart,
  validateTableQr,
} from "@/modules/orders/pricing";
import type {
  CreateOrderInput,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  OrderWithItems,
} from "@/modules/orders/types";

const ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, short_code, public_token, created_at, updated_at";

async function loadItems(client: SupabaseClient, orderIds: string[]): Promise<Map<string, OrderItemRecord[]>> {
  const byOrder = new Map<string, OrderItemRecord[]>();
  if (orderIds.length === 0) return byOrder;
  const { data: items, error } = await client
    .from("order_items")
    .select("id, order_id, product_id, product_name, quantity, unit_price_cents, note")
    .in("order_id", orderIds)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao carregar itens do pedido: ${error.message}`);
  const itemRows = (items ?? []) as Omit<OrderItemRecord, "addons">[];
  const { data: addons, error: addonsError } = await client
    .from("order_item_addons")
    .select("id, item_id, addon_name, price_cents")
    .in("item_id", itemRows.map((i) => i.id));
  if (addonsError) throw new Error(`Falha ao carregar adicionais do pedido: ${addonsError.message}`);
  const addonsByItem = new Map<string, OrderItemRecord["addons"]>();
  for (const a of (addons ?? []) as { id: string; item_id: string; addon_name: string | null; price_cents: number }[]) {
    const list = addonsByItem.get(a.item_id) ?? [];
    list.push({ id: a.id, addon_name: a.addon_name, price_cents: a.price_cents });
    addonsByItem.set(a.item_id, list);
  }
  for (const item of itemRows) {
    const list = byOrder.get(item.order_id) ?? [];
    list.push({ ...item, addons: addonsByItem.get(item.id) ?? [] });
    byOrder.set(item.order_id, list);
  }
  return byOrder;
}

/* ---------------- criacao (servidor, service_role) ---------------- */

export async function createOrder(
  service: SupabaseClient,
  input: CreateOrderInput,
): Promise<OrderWithItems> {
  const { data: tenant, error: tenantError } = await service
    .from("tenants")
    .select("id, slug, status, deleted_at")
    .eq("slug", input.tenantSlug)
    .limit(1)
    .maybeSingle();
  if (tenantError) throw new Error(`Falha ao buscar restaurante: ${tenantError.message}`);
  if (!tenant || tenant.status !== "active" || tenant.deleted_at) {
    throw new OrderValidationError("Restaurante nao encontrado ou nao esta aceitando pedidos.");
  }
  const tenantId = tenant.id as string;

  // Idempotencia: duplo toque com a mesma chave devolve o mesmo pedido.
  const { data: existing } = await service
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("idempotency_key", input.idempotencyKey)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (existing) {
    const items = await loadItems(service, [(existing as OrderRecord).id]);
    return { ...(existing as OrderRecord), items: items.get((existing as OrderRecord).id) ?? [] };
  }

  const { data: settingsRow } = await service
    .from("tenant_settings")
    .select("menu_options")
    .eq("tenant_id", tenantId)
    .limit(1)
    .maybeSingle();
  const settings = parseOrderSettings(settingsRow?.menu_options);

  let tableId: string | null = null;
  let tableNumber: number | null = null;
  if (input.fulfillment === "table") {
    const { data: qr } = await service
      .from("qr_codes")
      .select("id, tenant_id, destination, table_id, deleted_at")
      .eq("token", input.qrToken ?? "")
      .limit(1)
      .maybeSingle();
    const { data: table } = qr?.table_id
      ? await service
          .from("tables")
          .select("id, tenant_id, number, deleted_at")
          .eq("id", qr.table_id)
          .limit(1)
          .maybeSingle()
      : { data: null };
    const valid = validateTableQr(tenantId, qr ?? null, table ?? null);
    tableId = valid.tableId;
    tableNumber = valid.tableNumber;
  }

  const productIds = [...new Set(input.items.map((i) => i.productId))];
  const optionIds = [...new Set(input.items.flatMap((i) => i.addonOptionIds))];
  const [productsRes, linksRes, optionsRes] = await Promise.all([
    service
      .from("products")
      .select("id, tenant_id, name, price_cents, is_available, deleted_at")
      .in("id", productIds),
    service.from("product_addon_groups").select("product_id, group_id").eq("tenant_id", tenantId),
    optionIds.length
      ? service
          .from("addon_options")
          .select("id, tenant_id, group_id, name, extra_price_cents, is_available, deleted_at")
          .in("id", optionIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const res of [productsRes, linksRes, optionsRes]) {
    if (res.error) throw new Error(`Falha ao validar o cardapio: ${res.error.message}`);
  }
  const groupIds = [...new Set(((linksRes.data ?? []) as { group_id: string }[]).map((l) => l.group_id))];
  const { data: groups, error: groupsError } = groupIds.length
    ? await service
        .from("addon_groups")
        .select("id, tenant_id, name, is_required, min_choices, max_choices, deleted_at")
        .in("id", groupIds)
    : { data: [], error: null };
  if (groupsError) throw new Error(`Falha ao validar adicionais: ${groupsError.message}`);

  const productGroupIds = new Map<string, Set<string>>();
  for (const link of (linksRes.data ?? []) as { product_id: string; group_id: string }[]) {
    const set = productGroupIds.get(link.product_id) ?? new Set<string>();
    set.add(link.group_id);
    productGroupIds.set(link.product_id, set);
  }

  const priced = priceCart(
    tenantId,
    input.items,
    {
      products: (productsRes.data ?? []) as never[],
      groups: (groups ?? []) as never[],
      options: (optionsRes.data ?? []) as never[],
      productGroupIds,
    },
    input.fulfillment,
    settings,
  );

  const { data: order, error: orderError } = await service
    .from("orders")
    .insert({
      tenant_id: tenantId,
      table_id: tableId,
      table_number: tableNumber,
      fulfillment: input.fulfillment,
      customer_name: input.customerName,
      customer_contact: input.customerPhone,
      delivery_address: input.fulfillment === "delivery" ? input.deliveryAddress : null,
      address_reference: input.fulfillment === "delivery" ? input.addressReference : null,
      payment_method: input.paymentMethod,
      status: "received",
      subtotal_cents: priced.subtotalCents,
      delivery_fee_cents: priced.deliveryFeeCents,
      total_cents: priced.totalCents,
      notes: input.notes,
      public_token: makePublicToken(),
      short_code: makeShortCode(),
      idempotency_key: input.idempotencyKey,
    })
    .select(ORDER_COLUMNS)
    .single();
  if (orderError) {
    // Corrida de idempotencia: outro toque gravou primeiro.
    if (orderError.code === "23505") {
      const { data: raced } = await service
        .from("orders")
        .select(ORDER_COLUMNS)
        .eq("tenant_id", tenantId)
        .eq("idempotency_key", input.idempotencyKey)
        .limit(1)
        .maybeSingle();
      if (raced) {
        const items = await loadItems(service, [(raced as OrderRecord).id]);
        return { ...(raced as OrderRecord), items: items.get((raced as OrderRecord).id) ?? [] };
      }
    }
    throw new Error(`Falha ao registrar o pedido: ${orderError.message}`);
  }
  const orderRecord = order as OrderRecord;

  for (const item of priced.items) {
    const { data: itemRow, error: itemError } = await service
      .from("order_items")
      .insert({
        tenant_id: tenantId,
        order_id: orderRecord.id,
        product_id: item.productId,
        product_name: item.productName,
        quantity: item.quantity,
        unit_price_cents: item.unitPriceCents,
        note: item.note,
      })
      .select("id")
      .single();
    if (itemError) throw new Error(`Falha ao registrar item do pedido: ${itemError.message}`);
    if (item.addons.length > 0) {
      const { error: addonError } = await service.from("order_item_addons").insert(
        item.addons.map((a) => ({
          tenant_id: tenantId,
          item_id: (itemRow as { id: string }).id,
          addon_option_id: a.optionId,
          addon_name: a.name,
          price_cents: a.priceCents,
        })),
      );
      if (addonError) throw new Error(`Falha ao registrar adicional do pedido: ${addonError.message}`);
    }
  }

  await service.from("order_status_history").insert({
    tenant_id: tenantId,
    order_id: orderRecord.id,
    from_status: null,
    to_status: "received",
    actor_id: null,
  });

  const items = await loadItems(service, [orderRecord.id]);
  return { ...orderRecord, items: items.get(orderRecord.id) ?? [] };
}

/** Acompanhamento do cliente pelo token publico (servidor, service_role). */
export async function getOrderByPublicToken(
  service: SupabaseClient,
  token: string,
): Promise<OrderWithItems | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const { data, error } = await service
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("public_token", token)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Falha ao buscar pedido: ${error.message}`);
  if (!data) return null;
  const items = await loadItems(service, [(data as OrderRecord).id]);
  return { ...(data as OrderRecord), items: items.get((data as OrderRecord).id) ?? [] };
}

/* ---------------- Manager (sessao do membro, RLS) ---------------- */

export async function listOrders(
  client: SupabaseClient,
  tenantId: string,
  status?: OrderStatus | null,
): Promise<OrderWithItems[]> {
  let query = client
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(100);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw new Error(`Falha ao listar pedidos: ${error.message}`);
  const orders = (data ?? []) as OrderRecord[];
  const items = await loadItems(client, orders.map((o) => o.id));
  return orders.map((o) => ({ ...o, items: items.get(o.id) ?? [] }));
}

export async function countNewOrders(client: SupabaseClient, tenantId: string): Promise<number> {
  const { count, error } = await client
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("status", "received")
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao contar pedidos novos: ${error.message}`);
  return count ?? 0;
}

/** Avanca/cancela com historico. Tenant sempre da sessao; RLS isola. */
export async function updateOrderStatus(
  client: SupabaseClient,
  tenantId: string,
  orderId: string,
  toStatus: OrderStatus,
  actorId: string,
): Promise<OrderRecord> {
  const { data: current, error: readError } = await client
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (readError) throw new Error(`Falha ao buscar pedido: ${readError.message}`);
  if (!current) throw new OrderValidationError("Pedido nao encontrado neste restaurante.");
  assertOrderTransition((current as OrderRecord).status, toStatus);

  const { data: updated, error } = await client
    .from("orders")
    .update({ status: toStatus })
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .eq("status", (current as OrderRecord).status)
    .select(ORDER_COLUMNS)
    .single();
  if (error) throw new Error(`Falha ao atualizar pedido: ${error.message}`);

  const { error: historyError } = await client.from("order_status_history").insert({
    tenant_id: tenantId,
    order_id: orderId,
    from_status: (current as OrderRecord).status,
    to_status: toStatus,
    actor_id: actorId,
  });
  if (historyError) throw new Error(`Falha ao gravar historico do pedido: ${historyError.message}`);
  return updated as OrderRecord;
}
