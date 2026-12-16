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
  validateManualTable,
  validateTableQr,
} from "@/modules/orders/pricing";
import { assertCustomerCanCancel, canRateOrder, isValidRating } from "@/modules/orders/customer";
import { newOrderPushRoles, orderDestinationLabel } from "@/modules/orders/operation";
import {
  CLOSED_ORDER_STATUSES,
  FILTERED_ORDERS_LIMIT,
  OPEN_ORDERS_LIMIT,
  OPEN_ORDER_STATUSES,
  RECENT_CLOSED_ORDERS_LIMIT,
} from "@/modules/orders/polling";
import { isPushConfigured, sendWebPushToRoles } from "@/modules/notifications/push";
import type {
  CreateOrderInput,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  OrderWithItems,
  ReorderLine,
} from "@/modules/orders/types";

const ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, rating, rating_comment, rated_at, cancel_reason, cancelled_by, cancelled_at, table_selection, assigned_member_id, assigned_at, delivery_started_at, assignment_state, assignment_deadline_at, assignment_declined_member_ids, short_code, public_token, created_at, updated_at";

/** Colunas com a 0020 mas sem a 0021 (convite/contas/alerta). */
const TEAM_ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, rating, rating_comment, rated_at, cancel_reason, cancelled_by, cancelled_at, table_selection, assigned_member_id, assigned_at, delivery_started_at, short_code, public_token, created_at, updated_at";

/** Colunas com a 0019 mas sem a 0020 (equipe/operacao). */
const UX_ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, rating, rating_comment, rated_at, cancel_reason, cancelled_by, cancelled_at, short_code, public_token, created_at, updated_at";

/** Colunas anteriores a 0019: leitura tolera deploy antes das migrations
 * (avaliacao/cancelamento/atribuicao so funcionam apos aplicar). */
const LEGACY_ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, short_code, public_token, created_at, updated_at";

const ORDER_COLUMN_TIERS = [ORDER_COLUMNS, TEAM_ORDER_COLUMNS, UX_ORDER_COLUMNS, LEGACY_ORDER_COLUMNS];

function withUxDefaults(row: Record<string, unknown>): OrderRecord {
  return {
    rating: null,
    rating_comment: null,
    rated_at: null,
    cancel_reason: null,
    cancelled_by: null,
    cancelled_at: null,
    table_selection: null,
    assigned_member_id: null,
    assignment_state: null,
    assignment_deadline_at: null,
    assignment_declined_member_ids: [],
    assigned_at: null,
    delivery_started_at: null,
    ...row,
  } as unknown as OrderRecord;
}

function isMissingUxColumn(error: { message?: string } | null): boolean {
  return (
    !!error &&
    /rating|cancel_reason|cancelled_by|cancelled_at|table_selection|assigned_member_id|assigned_at|delivery_started_at/.test(
      error.message ?? "",
    )
  );
}

/** Executa a consulta tentando colunas completas -> 0019 -> legado. */
async function withOrderColumns<T extends { error: { message?: string } | null }>(
  run: (columns: string) => PromiseLike<T>,
): Promise<T> {
  let result = await run(ORDER_COLUMN_TIERS[0]);
  for (let i = 1; i < ORDER_COLUMN_TIERS.length && isMissingUxColumn(result.error); i++) {
    result = await run(ORDER_COLUMN_TIERS[i]);
  }
  return result;
}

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
    .select("id, item_id, addon_option_id, addon_name, price_cents")
    .in("item_id", itemRows.map((i) => i.id));
  if (addonsError) throw new Error(`Falha ao carregar adicionais do pedido: ${addonsError.message}`);
  const addonsByItem = new Map<string, OrderItemRecord["addons"]>();
  for (const a of (addons ?? []) as {
    id: string;
    item_id: string;
    addon_option_id: string | null;
    addon_name: string | null;
    price_cents: number;
  }[]) {
    const list = addonsByItem.get(a.item_id) ?? [];
    list.push({
      id: a.id,
      addon_option_id: a.addon_option_id,
      addon_name: a.addon_name,
      price_cents: a.price_cents,
    });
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
    const record = withUxDefaults(existing as Record<string, unknown>);
    const items = await loadItems(service, [record.id]);
    return { ...record, items: items.get(record.id) ?? [] };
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
  let tableSelection: "qr" | "manual" | null = null;
  if (input.fulfillment === "table" && !input.qrToken && input.tableId) {
    // Mesa escolhida manualmente (cliente trocou de modo no checkout):
    // valida mesa do tenant/ativa e marca "manual" para conferir.
    const { data: table } = await service
      .from("tables")
      .select("id, tenant_id, number, deleted_at")
      .eq("id", input.tableId)
      .limit(1)
      .maybeSingle();
    const valid = validateManualTable(tenantId, table ?? null);
    tableId = valid.tableId;
    tableNumber = valid.tableNumber;
    tableSelection = "manual";
  } else if (input.fulfillment === "table") {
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
    tableSelection = "qr";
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

  const orderInsert = {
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
  };
  let { data: order, error: orderError } = await service
    .from("orders")
    .insert({ ...orderInsert, table_selection: tableSelection })
    .select(ORDER_COLUMNS)
    .single();
  if (isMissingUxColumn(orderError)) {
    // Deploy antes da 0019/0020: pedido continua sendo criado.
    ({ data: order, error: orderError } = await service
      .from("orders")
      .insert(orderInsert)
      .select(LEGACY_ORDER_COLUMNS)
      .single());
  }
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
        const record = withUxDefaults(raced as Record<string, unknown>);
        const items = await loadItems(service, [record.id]);
        return { ...record, items: items.get(record.id) ?? [] };
      }
    }
    throw new Error(`Falha ao registrar o pedido: ${orderError.message}`);
  }
  const orderRecord = withUxDefaults(order as Record<string, unknown>);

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

  // Push de pedido novo (app fechado) para as funcoes relevantes —
  // dono/gerente/atendente/cozinha sempre, garcom se mesa, entregador
  // se delivery (newOrderPushRoles). Best-effort de verdade: sem
  // chaves VAPID nem consulta o banco; com chaves, envios em paralelo
  // com timeout curto e qualquer falha e engolida — o checkout do
  // cliente nunca espera alem do limite nem falha por causa do push.
  // So neste caminho de criacao: retorno idempotente nao reapita.
  if (isPushConfigured()) {
    try {
      const total = (orderRecord.total_cents / 100).toFixed(2).replace(".", ",");
      await sendWebPushToRoles(
        service,
        tenantId,
        newOrderPushRoles(orderRecord.fulfillment),
        {
          title: `Novo pedido${orderRecord.short_code ? ` ${orderRecord.short_code}` : ""}`,
          body: `${orderDestinationLabel(orderRecord)} — total R$ ${total}. Toque para aceitar.`,
          link: "/manager/orders",
        },
        { timeoutMs: 2500, ttlSeconds: 1800 },
      );
    } catch {
      /* push nunca derruba o pedido ja gravado */
    }
  }

  const items = await loadItems(service, [orderRecord.id]);
  return { ...orderRecord, items: items.get(orderRecord.id) ?? [] };
}

/** Acompanhamento do cliente pelo token publico (servidor, service_role). */
export async function getOrderByPublicToken(
  service: SupabaseClient,
  token: string,
): Promise<OrderWithItems | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const { data, error } = await withOrderColumns((columns) =>
    service.from("orders").select(columns).eq("public_token", token).is("deleted_at", null).limit(1).maybeSingle(),
  );
  if (error) throw new Error(`Falha ao buscar pedido: ${error.message}`);
  if (!data) return null;
  const record = withUxDefaults(data as unknown as Record<string, unknown>);
  const items = await loadItems(service, [record.id]);
  const { data: tenant } = await service
    .from("tenants")
    .select("slug, name")
    .eq("id", record.tenant_id)
    .limit(1)
    .maybeSingle();
  return {
    ...record,
    items: items.get(record.id) ?? [],
    tenant_slug: (tenant as { slug?: string } | null)?.slug ?? null,
    tenant_name: (tenant as { name?: string } | null)?.name ?? null,
  };
}

/** Auditoria de acao do cliente (sem usuario logado: actor null). */
async function recordCustomerAudit(
  service: SupabaseClient,
  order: OrderRecord,
  action: string,
  after: Record<string, unknown>,
): Promise<void> {
  const { error } = await service.from("audit_logs").insert({
    actor_id: null,
    tenant_id: order.tenant_id,
    action,
    entity: "orders",
    entity_id: order.id,
    before_data: { status: order.status },
    after_data: after,
  });
  if (error) throw new Error(`Falha ao gravar auditoria do pedido: ${error.message}`);
}

async function loadOrderByToken(
  service: SupabaseClient,
  token: string,
): Promise<OrderRecord | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const { data, error } = await withOrderColumns((columns) =>
    service.from("orders").select(columns).eq("public_token", token).is("deleted_at", null).limit(1).maybeSingle(),
  );
  if (error) throw new Error(`Falha ao buscar pedido: ${error.message}`);
  return data ? withUxDefaults(data as unknown as Record<string, unknown>) : null;
}

/**
 * Cancelamento pelo CLIENTE, pelo token do acompanhamento.
 * So enquanto "received" (antes do aceite); depois disso o restaurante
 * ja esta com o pedido e o cancelamento e conversa direta com ele.
 * Guarda de status no UPDATE evita corrida com o aceite do Manager.
 */
export async function cancelOrderByCustomer(
  service: SupabaseClient,
  token: string,
  reason: string | null,
): Promise<OrderRecord> {
  const order = await loadOrderByToken(service, token);
  if (!order) throw new OrderValidationError("Pedido nao encontrado. Confira o link.");
  try {
    assertCustomerCanCancel(order.status);
  } catch (e) {
    throw new OrderValidationError(e instanceof Error ? e.message : "Nao foi possivel cancelar.");
  }
  const { data: updated, error } = await service
    .from("orders")
    .update({
      status: "cancelled",
      cancel_reason: reason,
      cancelled_by: "customer",
      cancelled_at: new Date().toISOString(),
    })
    .eq("id", order.id)
    .eq("tenant_id", order.tenant_id)
    .eq("status", "received")
    .select(ORDER_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Falha ao cancelar pedido: ${error.message}`);
  if (!updated) {
    throw new OrderValidationError(
      "O restaurante acabou de aceitar seu pedido. Para cancelar, fale direto com o restaurante.",
    );
  }
  const { error: historyError } = await service.from("order_status_history").insert({
    tenant_id: order.tenant_id,
    order_id: order.id,
    from_status: "received",
    to_status: "cancelled",
    actor_id: null,
  });
  if (historyError) throw new Error(`Falha ao gravar historico do pedido: ${historyError.message}`);
  await recordCustomerAudit(service, order, "order.cancelled_by_customer", {
    status: "cancelled",
    cancel_reason: reason,
  });
  return updated as OrderRecord;
}

/**
 * Avaliacao do cliente (1-5 + comentario opcional), uma unica vez e
 * somente apos o pedido concluir. Guarda rating IS NULL no UPDATE.
 */
export async function rateOrderByCustomer(
  service: SupabaseClient,
  token: string,
  rating: number,
  comment: string | null,
): Promise<OrderRecord> {
  if (!isValidRating(rating)) {
    throw new OrderValidationError("Escolha de 1 a 5 estrelas para avaliar.");
  }
  const order = await loadOrderByToken(service, token);
  if (!order) throw new OrderValidationError("Pedido nao encontrado. Confira o link.");
  if (order.status !== "completed") {
    throw new OrderValidationError("A avaliacao abre quando o pedido for concluido.");
  }
  if (!canRateOrder(order.status, order.rating)) {
    throw new OrderValidationError("Este pedido ja foi avaliado. Obrigado!");
  }
  const { data: updated, error } = await service
    .from("orders")
    .update({ rating, rating_comment: comment, rated_at: new Date().toISOString() })
    .eq("id", order.id)
    .eq("tenant_id", order.tenant_id)
    .eq("status", "completed")
    .is("rating", null)
    .select(ORDER_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Falha ao gravar avaliacao: ${error.message}`);
  if (!updated) throw new OrderValidationError("Este pedido ja foi avaliado. Obrigado!");
  await recordCustomerAudit(service, order, "order.rated_by_customer", { rating });
  return updated as OrderRecord;
}

/**
 * "Pedir de novo": repete os itens do pedido com precos ATUAIS do banco.
 * Produto indisponivel/removido ou de outro tenant e pulado (nome vai
 * em skipped para avisar o cliente); adicional indisponivel ou nao
 * vinculado ao produto tambem e pulado. Nada e inventado.
 */
export async function buildReorderLines(
  service: SupabaseClient,
  token: string,
): Promise<{ tenantSlug: string | null; lines: ReorderLine[]; skipped: string[] }> {
  const order = await loadOrderByToken(service, token);
  if (!order) throw new OrderValidationError("Pedido nao encontrado. Confira o link.");
  const items = (await loadItems(service, [order.id])).get(order.id) ?? [];
  const { data: tenant } = await service
    .from("tenants")
    .select("slug")
    .eq("id", order.tenant_id)
    .limit(1)
    .maybeSingle();
  const tenantSlug = (tenant as { slug?: string } | null)?.slug ?? null;

  const productIds = [...new Set(items.map((i) => i.product_id).filter((v): v is string => !!v))];
  const optionIds = [
    ...new Set(
      items.flatMap((i) => i.addons.map((a) => a.addon_option_id).filter((v): v is string => !!v)),
    ),
  ];
  const [productsRes, optionsRes, linksRes] = await Promise.all([
    productIds.length
      ? service
          .from("products")
          .select("id, tenant_id, name, price_cents, is_available, deleted_at")
          .in("id", productIds)
      : Promise.resolve({ data: [], error: null }),
    optionIds.length
      ? service
          .from("addon_options")
          .select("id, tenant_id, group_id, name, extra_price_cents, is_available, deleted_at")
          .in("id", optionIds)
      : Promise.resolve({ data: [], error: null }),
    service.from("product_addon_groups").select("product_id, group_id").eq("tenant_id", order.tenant_id),
  ]);
  for (const res of [productsRes, optionsRes, linksRes]) {
    if (res.error) throw new Error(`Falha ao montar repeticao do pedido: ${res.error.message}`);
  }
  const productById = new Map(
    ((productsRes.data ?? []) as { id: string; tenant_id: string; name: string; price_cents: number; is_available: boolean; deleted_at: string | null }[]).map(
      (p) => [p.id, p],
    ),
  );
  const optionById = new Map(
    ((optionsRes.data ?? []) as { id: string; tenant_id: string; group_id: string; name: string; extra_price_cents: number; is_available: boolean; deleted_at: string | null }[]).map(
      (o) => [o.id, o],
    ),
  );
  const allowedGroups = new Map<string, Set<string>>();
  for (const link of (linksRes.data ?? []) as { product_id: string; group_id: string }[]) {
    const set = allowedGroups.get(link.product_id) ?? new Set<string>();
    set.add(link.group_id);
    allowedGroups.set(link.product_id, set);
  }

  const lines: ReorderLine[] = [];
  const skipped: string[] = [];
  for (const item of items) {
    const product = item.product_id ? productById.get(item.product_id) : undefined;
    if (!product || product.tenant_id !== order.tenant_id || product.deleted_at || !product.is_available) {
      skipped.push(item.product_name ?? "Item");
      continue;
    }
    const addons: ReorderLine["addons"] = [];
    for (const addon of item.addons) {
      const option = addon.addon_option_id ? optionById.get(addon.addon_option_id) : undefined;
      if (
        !option ||
        option.tenant_id !== order.tenant_id ||
        option.deleted_at ||
        !option.is_available ||
        !(allowedGroups.get(product.id)?.has(option.group_id) ?? false)
      ) {
        skipped.push(addon.addon_name ?? "Adicional");
        continue;
      }
      addons.push({ id: option.id, name: option.name, priceCents: option.extra_price_cents });
    }
    lines.push({
      productId: product.id,
      name: product.name,
      unitPriceCents: product.price_cents,
      quantity: item.quantity,
      note: item.note,
      addons,
    });
  }
  return { tenantSlug, lines, skipped };
}

/* ---------------- Manager (sessao do membro, RLS) ---------------- */

/**
 * Lista focada de operacao (Sprint Estabilidade P0-1): antes eram ate
 * 100 pedidos + itens a cada refresh de 8-10s. Agora:
 * - sem filtro: abertos sempre (ate OPEN_ORDERS_LIMIT, mais recentes)
 *   + fechados recentes limitados (RECENT_CLOSED_ORDERS_LIMIT);
 * - com filtro de status: ate FILTERED_ORDERS_LIMIT daquele status.
 * Itens acompanham os retornados (a tela Pedidos mostra itens tambem
 * dos fechados recentes); o teto total cai de 100 para 70 e, no uso
 * real (poucos abertos), a lista e so a operacao do momento.
 * As actions que procuram um pedido aqui operam sobre abertos, que
 * continuam sempre presentes.
 */
export async function listOrders(
  client: SupabaseClient,
  tenantId: string,
  status?: OrderStatus | null,
): Promise<OrderWithItems[]> {
  const run = (columns: string, statuses: readonly string[], limit: number) =>
    client
      .from("orders")
      .select(columns)
      .eq("tenant_id", tenantId)
      .in("status", [...statuses])
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(limit);

  let rows: Record<string, unknown>[];
  if (status) {
    const { data, error } = await withOrderColumns((columns) =>
      run(columns, [status], FILTERED_ORDERS_LIMIT),
    );
    if (error) throw new Error(`Falha ao listar pedidos: ${error.message}`);
    rows = (data ?? []) as unknown as Record<string, unknown>[];
  } else {
    const [open, closed] = await Promise.all([
      withOrderColumns((columns) => run(columns, OPEN_ORDER_STATUSES, OPEN_ORDERS_LIMIT)),
      withOrderColumns((columns) =>
        run(columns, CLOSED_ORDER_STATUSES, RECENT_CLOSED_ORDERS_LIMIT),
      ),
    ]);
    if (open.error) throw new Error(`Falha ao listar pedidos: ${open.error.message}`);
    if (closed.error) throw new Error(`Falha ao listar pedidos: ${closed.error.message}`);
    rows = [
      ...((open.data ?? []) as unknown as Record<string, unknown>[]),
      ...((closed.data ?? []) as unknown as Record<string, unknown>[]),
    ].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }
  const orders = rows.map(withUxDefaults);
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

/** Avanca/cancela com historico. Tenant sempre da sessao; RLS isola.
 * Fluxo: received -> accepted -> preparing -> ready -> completed
 * (preparing -> completed tambem, compatibilidade). Marcar "ready"
 * dispara a atribuicao de garcom/entregador na action que chama. */
export async function updateOrderStatus(
  client: SupabaseClient,
  tenantId: string,
  orderId: string,
  toStatus: OrderStatus,
  actorId: string,
  options?: { cancelReason?: string | null },
): Promise<OrderRecord> {
  const { data: current, error: readError } = await withOrderColumns((columns) =>
    client
      .from("orders")
      .select(columns)
      .eq("id", orderId)
      .eq("tenant_id", tenantId)
      .is("deleted_at", null)
      .limit(1)
      .maybeSingle(),
  );
  if (readError) throw new Error(`Falha ao buscar pedido: ${readError.message}`);
  if (!current) throw new OrderValidationError("Pedido nao encontrado neste restaurante.");
  const currentRecord = withUxDefaults(current as unknown as Record<string, unknown>);
  assertOrderTransition(currentRecord.status, toStatus);

  const fullPatch =
    toStatus === "cancelled"
      ? {
          status: toStatus,
          cancel_reason: options?.cancelReason ?? null,
          cancelled_by: "restaurant",
          cancelled_at: new Date().toISOString(),
        }
      : { status: toStatus };
  let { data: updated, error } = await client
    .from("orders")
    .update(fullPatch)
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .eq("status", currentRecord.status)
    .select(ORDER_COLUMNS)
    .maybeSingle();
  if (isMissingUxColumn(error)) {
    // Deploy antes da 0019/0020: atualiza so o status (a instrucao
    // anterior falhou inteira e nada foi gravado) e le no formato
    // legado. "ready" sem a 0020 falha no enum, com erro honesto.
    ({ data: updated, error } = await client
      .from("orders")
      .update({ status: toStatus })
      .eq("id", orderId)
      .eq("tenant_id", tenantId)
      .eq("status", currentRecord.status)
      .select(LEGACY_ORDER_COLUMNS)
      .maybeSingle());
  }
  if (error) {
    throw new Error(
      toStatus === "ready"
        ? `Falha ao marcar pronto (a migration 0020 ja foi aplicada?): ${error.message}`
        : `Falha ao atualizar pedido: ${error.message}`,
    );
  }
  if (!updated) throw new OrderValidationError("Pedido mudou de status. Atualize a pagina.");

  const { error: historyError } = await client.from("order_status_history").insert({
    tenant_id: tenantId,
    order_id: orderId,
    from_status: currentRecord.status,
    to_status: toStatus,
    actor_id: actorId,
  });
  if (historyError) throw new Error(`Falha ao gravar historico do pedido: ${historyError.message}`);
  return withUxDefaults(updated as unknown as Record<string, unknown>);
}
