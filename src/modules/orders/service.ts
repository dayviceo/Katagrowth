/**
 * orders - serviço de domínio do FOOD ORDER.
 * Criacao de pedido: SOMENTE no servidor, com service_role, depois de
 * validar tenant ativo, catálogo do tenant e precos do banco
 * (pricing.ts). O anon nunca acessa as tabelas de pedidos.
 * Manager: cliente de sessão do membro (RLS restringe ao tenant).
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
import {
  assertCustomerCanCancel,
  canRateOrder,
  canReportOrderIssue,
  isValidRating,
  MAX_ORDER_ISSUE_REPORTS,
  ORDER_ISSUE_LABELS,
  validateOrderIssue,
} from "@/modules/orders/customer";
import { notifyRoles } from "@/modules/notifications/service";
import { newOrderPushRoles, orderDestinationLabel } from "@/modules/orders/operation";
import {
  CLOSED_ORDER_STATUSES,
  FILTERED_ORDERS_LIMIT,
  OPEN_ORDERS_LIMIT,
  OPEN_ORDER_STATUSES,
  RECENT_CLOSED_ORDERS_LIMIT,
} from "@/modules/orders/polling";
import { isPushConfigured, sendWebPushToRoles } from "@/modules/notifications/push";
import { composeStructuredAddress, type StructuredAddress } from "@/modules/delivery/geo";
import { customerKey } from "@/modules/crm/calc";
import {
  attachCouponClaim,
  claimCoupon,
  releaseCouponClaim,
  releaseCouponForOrder,
  type CouponClaim,
} from "@/modules/crm/service";
import { resolveDelivery } from "@/modules/delivery/service";
import type {
  CreateOrderInput,
  OrderIssue,
  OrderIssueCategory,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  OrderWithItems,
  ReorderLine,
} from "@/modules/orders/types";

const ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, delivery_zone_id, delivery_zone_name, delivery_eta_minutes, delivery_latitude, delivery_longitude, delivery_cep, delivery_street, delivery_number, delivery_district, delivery_complement, delivery_city, delivery_uf, payment_method, status, subtotal_cents, delivery_fee_cents, coupon_id, coupon_code, discount_cents, total_cents, notes, rating, rating_comment, rated_at, cancel_reason, cancelled_by, cancelled_at, table_selection, assigned_member_id, assigned_at, delivery_started_at, assignment_state, assignment_deadline_at, assignment_declined_member_ids, short_code, public_token, created_at, updated_at";

/** Colunas com a 0026 mas sem a 0027 (CRM/cupons). */
const PRE_COUPON_ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, delivery_zone_id, delivery_zone_name, delivery_eta_minutes, delivery_latitude, delivery_longitude, delivery_cep, delivery_street, delivery_number, delivery_district, delivery_complement, delivery_city, delivery_uf, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, rating, rating_comment, rated_at, cancel_reason, cancelled_by, cancelled_at, table_selection, assigned_member_id, assigned_at, delivery_started_at, assignment_state, assignment_deadline_at, assignment_declined_member_ids, short_code, public_token, created_at, updated_at";

/** Colunas com a 0021 mas sem a 0026 (zonas/mapa). */
const PRE_ZONE_ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, rating, rating_comment, rated_at, cancel_reason, cancelled_by, cancelled_at, table_selection, assigned_member_id, assigned_at, delivery_started_at, assignment_state, assignment_deadline_at, assignment_declined_member_ids, short_code, public_token, created_at, updated_at";

/** Colunas com a 0020 mas sem a 0021 (convite/contas/alerta). */
const TEAM_ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, rating, rating_comment, rated_at, cancel_reason, cancelled_by, cancelled_at, table_selection, assigned_member_id, assigned_at, delivery_started_at, short_code, public_token, created_at, updated_at";

/** Colunas com a 0019 mas sem a 0020 (equipe/operação). */
const UX_ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, rating, rating_comment, rated_at, cancel_reason, cancelled_by, cancelled_at, short_code, public_token, created_at, updated_at";

/** Colunas anteriores a 0019: leitura tolera deploy antes das migrations
 * (avaliação/cancelamento/atribuição só funcionam após aplicar). */
const LEGACY_ORDER_COLUMNS =
  "id, tenant_id, table_id, table_number, fulfillment, customer_name, customer_contact, delivery_address, address_reference, payment_method, status, subtotal_cents, delivery_fee_cents, total_cents, notes, short_code, public_token, created_at, updated_at";

const ORDER_COLUMN_TIERS = [
  ORDER_COLUMNS,
  PRE_COUPON_ORDER_COLUMNS,
  PRE_ZONE_ORDER_COLUMNS,
  TEAM_ORDER_COLUMNS,
  UX_ORDER_COLUMNS,
  LEGACY_ORDER_COLUMNS,
];

function withUxDefaults(row: Record<string, unknown>): OrderRecord {
  return {
    delivery_zone_id: null,
    delivery_zone_name: null,
    delivery_eta_minutes: null,
    delivery_latitude: null,
    delivery_longitude: null,
    delivery_cep: null,
    delivery_street: null,
    delivery_number: null,
    delivery_district: null,
    delivery_complement: null,
    delivery_city: null,
    delivery_uf: null,
    coupon_id: null,
    coupon_code: null,
    discount_cents: 0,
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
    /rating|cancel_reason|cancelled_by|cancelled_at|table_selection|assigned_member_id|assigned_at|delivery_started_at|delivery_zone|delivery_eta|delivery_latitude|delivery_longitude|delivery_cep|delivery_street|delivery_number|delivery_district|delivery_complement|delivery_city|delivery_uf|coupon_id|coupon_code|discount_cents/.test(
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
    throw new OrderValidationError("Restaurante não encontrado ou não está aceitando pedidos.");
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
    // válida mesa do tenant/ativa e marca "manual" para conferir.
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
    if (res.error) throw new Error(`Falha ao validar o cardápio: ${res.error.message}`);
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

  // Delivery por zona (0026): servidor resolve zona/taxa/mínimo/tempo
  // a partir do bairro/coordenada — cliente nunca manda taxa.
  const structuredAddress: StructuredAddress = {
    cep: input.deliveryCep,
    street: input.deliveryStreet,
    number: input.deliveryNumber,
    district: input.deliveryDistrict,
    complement: input.deliveryComplement,
    city: input.deliveryCity,
    uf: input.deliveryUf,
  };
  const hasStructured = !!(
    structuredAddress.street && structuredAddress.number && structuredAddress.district
  );
  const delivery =
    input.fulfillment === "delivery"
      ? await resolveDelivery(service, tenantId, settings, structuredAddress)
      : null;
  if (delivery?.resolution.status === "blocked") {
    throw new OrderValidationError(delivery.resolution.message);
  }
  const deliveryTerms = delivery
    ? {
        feeCents: delivery.resolution.feeCents,
        minOrderCents: delivery.resolution.minOrderCents,
      }
    : undefined;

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
    deliveryTerms,
  );

  // Cupom (0027): reserva transacional no servidor sobre o subtotal
  // precificado do banco. Cliente só mandou o código; desconto e
  // limite são decididos na RPC claim_coupon (trava a linha do cupom).
  let couponClaim: CouponClaim | null = null;
  if (input.couponCode) {
    const claimed = await claimCoupon(
      service,
      tenantId,
      input.couponCode,
      customerKey(input.customerName, input.customerPhone),
      priced.subtotalCents,
    );
    if ("error" in claimed) throw new OrderValidationError(claimed.error);
    couponClaim = claimed.claim;
  }
  const discountCents = couponClaim?.discountCents ?? 0;

  const orderInsert = {
    tenant_id: tenantId,
    table_id: tableId,
    table_number: tableNumber,
    fulfillment: input.fulfillment,
    customer_name: input.customerName,
    customer_contact: input.customerPhone,
    delivery_address:
      input.fulfillment === "delivery"
        ? hasStructured
          ? composeStructuredAddress(structuredAddress)
          : input.deliveryAddress
        : null,
    address_reference: input.fulfillment === "delivery" ? input.addressReference : null,
    delivery_zone_id:
      delivery?.resolution.status === "zone" ? delivery.resolution.zone.id : null,
    delivery_zone_name:
      delivery?.resolution.status === "zone" ? delivery.resolution.zone.name : null,
    delivery_eta_minutes: delivery ? delivery.resolution.etaMinutes : null,
    delivery_latitude: delivery?.destination?.latitude ?? null,
    delivery_longitude: delivery?.destination?.longitude ?? null,
    delivery_cep: input.fulfillment === "delivery" ? input.deliveryCep : null,
    delivery_street: input.fulfillment === "delivery" ? input.deliveryStreet : null,
    delivery_number: input.fulfillment === "delivery" ? input.deliveryNumber : null,
    delivery_district: input.fulfillment === "delivery" ? input.deliveryDistrict : null,
    delivery_complement: input.fulfillment === "delivery" ? input.deliveryComplement : null,
    delivery_city: input.fulfillment === "delivery" ? input.deliveryCity : null,
    delivery_uf: input.fulfillment === "delivery" ? input.deliveryUf : null,
    payment_method: input.paymentMethod,
    status: "received",
    subtotal_cents: priced.subtotalCents,
    delivery_fee_cents: priced.deliveryFeeCents,
    coupon_id: couponClaim?.couponId ?? null,
    coupon_code: couponClaim?.code ?? null,
    discount_cents: discountCents,
    total_cents: priced.subtotalCents - discountCents + priced.deliveryFeeCents,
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
  if (isMissingUxColumn(orderError) && couponClaim) {
    // Sem a 0027 não há onde gravar o desconto: solta a reserva e
    // recusa com mensagem clara em vez de fechar sem o desconto.
    await releaseCouponClaim(service, couponClaim.redemptionId);
    throw new OrderValidationError(
      "Cupom indisponível no momento. Remova o cupom ou tente de novo em instantes.",
    );
  }
  if (isMissingUxColumn(orderError)) {
    // Deploy antes das migrations: pedido continua sendo criado sem
    // os campos novos (zona/coordenada ficam para depois da 0026).
    const {
      delivery_zone_id: _zoneId,
      delivery_zone_name: _zoneName,
      delivery_eta_minutes: _eta,
      delivery_latitude: _lat,
      delivery_longitude: _lng,
      delivery_cep: _cep,
      delivery_street: _street,
      delivery_number: _number,
      delivery_district: _district,
      delivery_complement: _complement,
      delivery_city: _city,
      delivery_uf: _uf,
      coupon_id: _couponId,
      coupon_code: _couponCode,
      discount_cents: _discount,
      ...legacyInsert
    } = orderInsert;
    ({ data: order, error: orderError } = await service
      .from("orders")
      .insert(legacyInsert)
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
        // O pedido que venceu a corrida já tem o uso dele; esta
        // reserva duplicada volta a ficar livre.
        if (couponClaim) await releaseCouponClaim(service, couponClaim.redemptionId);
        const record = withUxDefaults(raced as Record<string, unknown>);
        const items = await loadItems(service, [record.id]);
        return { ...record, items: items.get(record.id) ?? [] };
      }
    }
    if (couponClaim) await releaseCouponClaim(service, couponClaim.redemptionId);
    throw new Error(`Falha ao registrar o pedido: ${orderError.message}`);
  }
  const orderRecord = withUxDefaults(order as Record<string, unknown>);
  if (couponClaim) {
    // Uso confirmado ligado ao pedido; se isto falhar, a reserva
    // expira em 15 min e o pedido já está gravado com o desconto.
    await attachCouponClaim(service, couponClaim.redemptionId, orderRecord.id).catch(() => undefined);
  }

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

  // Push de pedido novo (app fechado) para as funções relevantes —
  // dono/gerente/atendente/cozinha sempre, garçom se mesa, entregador
  // se delivery (newOrderPushRoles). Best-effort de verdade: sem
  // chaves VAPID nem consulta o banco; com chaves, envios em paralelo
  // com timeout curto e qualquer falha e engolida — o checkout do
  // cliente nunca espera além do limite nem falha por causa do push.
  // So neste caminho de criacao: retorno idempotente não reapita.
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
      /* push nunca derruba o pedido já gravado */
    }
  }

  const items = await loadItems(service, [orderRecord.id]);
  return { ...orderRecord, items: items.get(orderRecord.id) ?? [] };
}

/** Acompanhamento do cliente pelo token público (servidor, service_role). */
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
  // Coordenada do destino é interna da equipe (0026): nunca no link público.
  record.delivery_latitude = null;
  record.delivery_longitude = null;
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
    issue: await loadLatestOrderIssue(service, record.id).catch(() => null),
  };
}

/** Auditoria de ação do cliente (sem usuário logado: actor null). */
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
 * já está com o pedido e o cancelamento e conversa direta com ele.
 * Guarda de status no UPDATE evita corrida com o aceite do Manager.
 */
export async function cancelOrderByCustomer(
  service: SupabaseClient,
  token: string,
  reason: string | null,
): Promise<OrderRecord> {
  const order = await loadOrderByToken(service, token);
  if (!order) throw new OrderValidationError("Pedido não encontrado. Confira o link.");
  try {
    assertCustomerCanCancel(order.status);
  } catch (e) {
    throw new OrderValidationError(e instanceof Error ? e.message : "Não foi possível cancelar.");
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
  if (historyError) throw new Error(`Falha ao gravar histórico do pedido: ${historyError.message}`);
  await releaseCouponForOrder(service, order.tenant_id, order.id);
  await recordCustomerAudit(service, order, "order.cancelled_by_customer", {
    status: "cancelled",
    cancel_reason: reason,
  });
  return updated as OrderRecord;
}

/**
 * Avaliação do cliente (1-5 + comentario opcional), uma única vez e
 * somente após o pedido concluir. Guarda rating IS NULL no UPDATE.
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
  if (!order) throw new OrderValidationError("Pedido não encontrado. Confira o link.");
  if (order.status !== "completed") {
    throw new OrderValidationError("A avaliação abre quando o pedido for concluido.");
  }
  if (!canRateOrder(order.status, order.rating)) {
    throw new OrderValidationError("Este pedido já foi avaliado. Obrigado!");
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
  if (error) throw new Error(`Falha ao gravar avaliação: ${error.message}`);
  if (!updated) throw new OrderValidationError("Este pedido já foi avaliado. Obrigado!");
  await recordCustomerAudit(service, order, "order.rated_by_customer", { rating });
  return updated as OrderRecord;
}

/**
 * "Pedir de novo": repete os itens do pedido com precos ATUAIS do banco.
 * Produto indisponível/removido ou de outro tenant e pulado (nome vai
 * em skipped para avisar o cliente); adicional indisponível ou não
 * vinculado ao produto também e pulado. Nada e inventado.
 */
export async function buildReorderLines(
  service: SupabaseClient,
  token: string,
): Promise<{ tenantSlug: string | null; lines: ReorderLine[]; skipped: string[] }> {
  const order = await loadOrderByToken(service, token);
  if (!order) throw new OrderValidationError("Pedido não encontrado. Confira o link.");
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

/* ---------------- Manager (sessão do membro, RLS) ---------------- */

/**
 * Lista focada de operação (Sprint Estabilidade P0-1): antes eram até
 * 100 pedidos + itens a cada refresh de 8-10s. Agora:
 * - sem filtro: abertos sempre (até OPEN_ORDERS_LIMIT, mais recentes)
 *   + fechados recentes limitados (RECENT_CLOSED_ORDERS_LIMIT);
 * - com filtro de status: até FILTERED_ORDERS_LIMIT daquele status.
 * Itens acompanham os retornados (a tela Pedidos mostra itens também
 * dos fechados recentes); o teto total cai de 100 para 70 e, no uso
 * real (poucos abertos), a lista e só a operação do momento.
 * As actions que procuram um pedido aqui operam sobre abertos, que
 * continuam sempre presentes.
 */
/** Teto da lista quando há período explícito (link de métrica). */
export const RANGED_ORDERS_LIMIT = 200;

export async function listOrders(
  client: SupabaseClient,
  tenantId: string,
  status?: OrderStatus | null,
  /**
   * Período explícito (link de barra/canal/estatística): limita a
   * consulta no banco por created_at, para o filtro de data não
   * depender dos fechados recentes. Sem range, nada muda.
   */
  range?: { fromIso: string; toIso: string } | null,
): Promise<OrderWithItems[]> {
  const run = (columns: string, statuses: readonly string[], limit: number) => {
    let query = client
      .from("orders")
      .select(columns)
      .eq("tenant_id", tenantId)
      .in("status", [...statuses])
      .is("deleted_at", null);
    if (range) query = query.gte("created_at", range.fromIso).lt("created_at", range.toIso);
    return query.order("created_at", { ascending: false }).limit(limit);
  };

  let rows: Record<string, unknown>[];
  if (status) {
    const { data, error } = await withOrderColumns((columns) =>
      run(columns, [status], range ? RANGED_ORDERS_LIMIT : FILTERED_ORDERS_LIMIT),
    );
    if (error) throw new Error(`Falha ao listar pedidos: ${error.message}`);
    rows = (data ?? []) as unknown as Record<string, unknown>[];
  } else {
    const [open, closed] = await Promise.all([
      withOrderColumns((columns) => run(columns, OPEN_ORDER_STATUSES, OPEN_ORDERS_LIMIT)),
      withOrderColumns((columns) =>
        run(columns, CLOSED_ORDER_STATUSES, range ? RANGED_ORDERS_LIMIT : RECENT_CLOSED_ORDERS_LIMIT),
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

/** Avanca/cancela com histórico. Tenant sempre da sessão; RLS isola.
 * Fluxo: received -> accepted -> preparing -> ready -> completed
 * (preparing -> completed também, compatibilidade). Marcar "ready"
 * dispara a atribuição de garçom/entregador na action que chama. */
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
  if (!current) throw new OrderValidationError("Pedido não encontrado neste restaurante.");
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
    // Deploy antes da 0019/0020: atualiza só o status (a instrucao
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
        ? "Não foi possível marcar como pronto agora. Tente de novo em alguns instantes."
        : `Falha ao atualizar pedido: ${error.message}`,
    );
  }
  if (!updated) throw new OrderValidationError("Pedido mudou de status. Atualize a página.");

  const { error: historyError } = await client.from("order_status_history").insert({
    tenant_id: tenantId,
    order_id: orderId,
    from_status: currentRecord.status,
    to_status: toStatus,
    actor_id: actorId,
  });
  if (historyError) throw new Error(`Falha ao gravar histórico do pedido: ${historyError.message}`);
  if (toStatus === "cancelled") {
    await releaseCouponForOrder(client, tenantId, orderId);
  }
  return withUxDefaults(updated as unknown as Record<string, unknown>);
}

/* ---------------- relato de problema do cliente ---------------- */

/**
 * Relato de problema ("faltou um item", "veio errado", "chegou
 * frio", outro + texto) enviado pelo cliente no acompanhamento,
 * durante o andamento ou depois da entrega. Sem migration: o
 * registro vive na auditoria (order.issue_reported, com data/hora) e
 * o aviso chega ao sino de dono/gerente/atendente (notifyRoles, com
 * push). Editar = enviar de novo: o relato mais recente é o que vale
 * no painel e no acompanhamento; o histórico fica na auditoria.
 * Anti-spam: teto de envios por pedido e reenvio idêntico não gera
 * aviso novo. Avaliação existente nunca é apagada por um relato.
 */
export const ORDER_ISSUE_AUDIT_ACTION = "order.issue_reported";

interface IssueAuditRow {
  entity_id: string;
  after_data: { category?: string; message?: string | null; reported_at?: string } | null;
  created_at: string;
}

function issueFromAuditRow(row: IssueAuditRow): OrderIssue | null {
  const category = row.after_data?.category;
  if (
    category !== "missing_item" &&
    category !== "wrong_item" &&
    category !== "cold" &&
    category !== "other"
  ) {
    return null;
  }
  return {
    category,
    message: row.after_data?.message ?? null,
    reported_at: row.after_data?.reported_at ?? row.created_at,
  };
}

async function loadOrderIssueAudits(
  client: SupabaseClient,
  orderId: string,
): Promise<IssueAuditRow[]> {
  const { data, error } = await client
    .from("audit_logs")
    .select("entity_id, after_data, created_at")
    .eq("entity", "orders")
    .eq("entity_id", orderId)
    .eq("action", ORDER_ISSUE_AUDIT_ACTION)
    .order("created_at", { ascending: false })
    .limit(MAX_ORDER_ISSUE_REPORTS + 1);
  if (error) throw new Error(`Falha ao buscar relatos do pedido: ${error.message}`);
  return (data ?? []) as IssueAuditRow[];
}

/** Último relato do pedido (acompanhamento do cliente), ou null. */
export async function loadLatestOrderIssue(
  client: SupabaseClient,
  orderId: string,
): Promise<OrderIssue | null> {
  const rows = await loadOrderIssueAudits(client, orderId);
  for (const row of rows) {
    const issue = issueFromAuditRow(row);
    if (issue) return issue;
  }
  return null;
}

/**
 * Último relato de cada pedido da lista (destaque no painel).
 * Cliente de sessão: RLS de audit_logs restringe ao tenant. Falha
 * vira mapa vazio — destaque nunca derruba a tela de pedidos.
 */
export async function listLatestOrderIssues(
  client: SupabaseClient,
  tenantId: string,
  orderIds: string[],
): Promise<Map<string, OrderIssue>> {
  const result = new Map<string, OrderIssue>();
  if (orderIds.length === 0) return result;
  try {
    const { data, error } = await client
      .from("audit_logs")
      .select("entity_id, after_data, created_at")
      .eq("tenant_id", tenantId)
      .eq("entity", "orders")
      .eq("action", ORDER_ISSUE_AUDIT_ACTION)
      .in("entity_id", orderIds)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) return result;
    for (const row of (data ?? []) as IssueAuditRow[]) {
      if (result.has(row.entity_id)) continue;
      const issue = issueFromAuditRow(row);
      if (issue) result.set(row.entity_id, issue);
    }
  } catch {
    /* destaque opcional: painel continua sem ele */
  }
  return result;
}

export async function reportOrderIssueByCustomer(
  service: SupabaseClient,
  token: string,
  category: OrderIssueCategory,
  message: string | null,
): Promise<OrderIssue> {
  const validationError = validateOrderIssue(category, message);
  if (validationError) throw new OrderValidationError(validationError);
  const order = await loadOrderByToken(service, token);
  if (!order) throw new OrderValidationError("Pedido não encontrado. Confira o link.");
  if (!canReportOrderIssue(order.status)) {
    throw new OrderValidationError(
      "Este pedido foi cancelado. Se precisar de ajuda, fale direto com o restaurante.",
    );
  }
  const text = message?.trim() ? message.trim().slice(0, 500) : null;
  const previous = await loadOrderIssueAudits(service, order.id);
  const latest = previous.map(issueFromAuditRow).find((issue) => issue !== null) ?? null;
  // Reenvio idêntico: já está registrado, não apita de novo.
  if (latest && latest.category === category && latest.message === text) return latest;
  if (previous.length >= MAX_ORDER_ISSUE_REPORTS) {
    throw new OrderValidationError(
      "Você já enviou vários relatos deste pedido. Para continuar, fale direto com o restaurante.",
    );
  }
  const issue: OrderIssue = {
    category,
    message: text,
    reported_at: new Date().toISOString(),
  };
  await recordCustomerAudit(service, order, ORDER_ISSUE_AUDIT_ACTION, {
    category: issue.category,
    message: issue.message,
    reported_at: issue.reported_at,
  });
  // Aviso visível para quem resolve: dono, gerente e atendente.
  // Best-effort: relato já gravado nunca cai por falha de aviso.
  try {
    await notifyRoles(service, order.tenant_id, ["owner", "manager", "staff"], {
      type: "order_issue",
      title: `Problema relatado no pedido${order.short_code ? ` ${order.short_code}` : ""}`,
      body: `${ORDER_ISSUE_LABELS[category]}${text ? ` — ${text}` : ""}`,
      link: "/manager/orders",
    });
  } catch {
    /* sino/push são complemento; o destaque no pedido é o registro */
  }
  return issue;
}
