// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime } from "@/lib/format";
import { listOrders } from "@/modules/orders/service";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  type Fulfillment,
  type OrderStatus,
} from "@/modules/orders/types";
import {
  filterOrders,
  groupOrders,
  orderListHref,
  parseOrderListParams,
  toOrderListItem,
  GROUP_STATUSES,
  ORDER_GROUPS,
  type OrderGroup,
  type OrderListFilter,
  type OrderListItem,
} from "@/modules/orders/list-view";
import { OrdersAutoRefresh } from "@/modules/orders/components/OrdersAutoRefresh";
import { openOrdersSignature } from "@/modules/orders/polling";
import { ManagerCancelOrder } from "@/modules/orders/components/ManagerCancelOrder";
import { operateOrderAction, reassignOrderAction } from "@/app/(manager)/manager/orders/actions";
import type { MemberRole } from "@/lib/auth/roles";
import {
  allowedOrderActions,
  nextStepLabel,
  ORDER_ACTION_LABELS,
  type OrderAction,
} from "@/modules/orders/operation";
import { listTeamMembers } from "@/modules/team/service";
import { AVAILABILITY_LABELS, deliveryRoleFor, type TeamMember } from "@/modules/team/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

/** Rótulos curtos dos chips de status dentro de cada aba. */
const STATUS_CHIP_LABELS: Record<OrderStatus, string> = {
  received: "Novos",
  accepted: "Aceitos",
  preparing: "Preparando",
  ready: "Prontos",
  completed: "Concluídos",
  cancelled: "Cancelados",
};

const TYPE_FILTERS: { value: Fulfillment | null; label: string }[] = [
  { value: null, label: "Todos" },
  { value: "table", label: "Mesa" },
  { value: "delivery", label: "Delivery" },
  { value: "pickup", label: "Retirada" },
];

const BUTTON_ACTIONS: OrderAction[] = [
  "accept",
  "prepare",
  "ready",
  "accept_assignment",
  "take_ready",
  "complete",
  "nudge",
  "decline_assignment",
];

/** Faixa lateral por status: a fila se lê pela cor antes do texto. */
const STATUS_STRIPE: Record<OrderStatus, string> = {
  received: "border-l-amber-600",
  accepted: "border-l-[var(--kg-border-strong)]",
  preparing: "border-l-amber-600",
  ready: "border-l-brand-600",
  completed: "border-l-[var(--kg-border-strong)]",
  cancelled: "border-l-red-600",
};

const STATUS_BADGE: Record<OrderStatus, string> = {
  received: "bg-amber-700 text-white",
  accepted: "bg-[var(--kg-status-info-bg)] text-[var(--kg-status-info-fg)]",
  preparing: "bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)]",
  ready: "bg-[var(--kg-status-ready-bg)] text-[var(--kg-status-ready-fg)]",
  completed: "bg-[var(--kg-surface-2)] text-[var(--kg-text)]",
  cancelled: "bg-[var(--kg-status-late-bg)] text-[var(--kg-status-late-fg)]",
};

function chipClass(active: boolean): string {
  return `kg-chip min-h-11 shrink-0 whitespace-nowrap px-3.5 ${active ? "border-brand-600 bg-brand-600 text-white" : "border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]"}`;
}

/**
 * Card da LISTA: recebe OrderListItem (sem telefone — ver
 * toOrderListItem). O telefone chega separado e só é renderizado
 * dentro de "Detalhes do pedido", nunca exposto na lista.
 */
function OrderCard({
  order,
  customerContact,
  members,
  role,
  memberId,
  canReassign,
}: {
  order: OrderListItem;
  customerContact: string | null;
  members: TeamMember[];
  role: MemberRole;
  memberId: string;
  canReassign: boolean;
}) {
  const assignee = order.assigned_member_id
    ? members.find((m) => m.id === order.assigned_member_id)
    : null;
  const neededRole = deliveryRoleFor(order.fulfillment);
  const candidates = neededRole
    ? members.filter((m) => m.role === neededRole && m.status === "active")
    : [];
  const isNew = order.status === "received";
  const actions = allowedOrderActions(role, order, memberId);
  const phoneDigits = (customerContact ?? "").replace(/\D/g, "");
  return (
    <Card className={`border-l-4 ${STATUS_STRIPE[order.status]} ${isNew ? "ring-2 ring-[var(--kg-status-new-dot)]" : ""}`}>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="kg-section-title break-words">
            {order.short_code ?? "Pedido"}{" "}
            <span className={`kg-badge ml-1 align-middle ${STATUS_BADGE[order.status]}`}>
              {ORDER_STATUS_LABELS[order.status]}
            </span>
          </p>
          <p className="mt-2 flex w-fit max-w-full break-words rounded-2xl bg-ink-900 px-3.5 py-1.5 text-base font-extrabold tracking-wide text-white">
            {order.fulfillment === "table"
              ? `MESA ${order.table_number ?? "?"} — entregar na mesa${order.table_selection === "manual" ? " (mesa escolhida pelo cliente — conferir)" : ""}`
              : order.fulfillment === "delivery"
                ? "DELIVERY"
                : "RETIRADA NO BALCÃO"}
          </p>
          <p className="mt-1.5 text-sm font-medium text-[var(--kg-muted)]">{formatDateTime(order.created_at)}</p>
        </div>
        <p className="shrink-0 text-xl font-extrabold tabular-nums tracking-tight text-[var(--kg-text)] sm:text-2xl">{formatBRL(order.total_cents)}</p>
      </div>

      <ul className="mt-2.5 flex min-w-0 flex-col gap-1.5 border-t border-[var(--kg-border)] pt-2.5 text-base">
        {order.items.map((item) => (
          <li key={item.id} className="min-w-0 break-words">
            <span className="break-words font-semibold">
              {item.quantity}x {item.product_name ?? "Item"}
            </span>{" "}
            <span className="text-[var(--kg-muted)]">
              ({formatBRL((item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity)})
            </span>
            {item.addons.map((a) => (
              <p key={a.id} className="break-words pl-4 text-sm text-[var(--kg-muted)]">
                + {a.addon_name ?? "Adicional"}
                {a.price_cents > 0 ? ` (${formatBRL(a.price_cents)})` : ""}
              </p>
            ))}
            {item.note && <p className="break-words pl-4 text-sm font-semibold italic text-[var(--kg-status-new-fg)]">Obs.: {item.note}</p>}
          </li>
        ))}
      </ul>

      <dl className="mt-2.5 grid min-w-0 gap-x-6 gap-y-1.5 break-words border-t border-[var(--kg-border)] pt-2.5 text-base leading-relaxed text-[var(--kg-text)] sm:grid-cols-2">
        {order.customer_name && (
          <div>
            Cliente: <strong>{order.customer_name}</strong>
          </div>
        )}
        {order.fulfillment === "delivery" && order.delivery_address && (
          <div>
            Endereço: <strong>{order.delivery_address}</strong>
            {order.address_reference ? ` (${order.address_reference})` : ""}
          </div>
        )}
        {order.status === "ready" && order.fulfillment !== "pickup" && (
          <div>
            {assignee ? (
              <>
                Responsável: <strong>{assignee.display_name ?? assignee.invited_email ?? "Equipe"}</strong>
                {order.delivery_started_at ? " · já saiu para entregar" : " · aguardando sair"}
              </>
            ) : (
              <strong className="text-[var(--kg-status-new-fg)]">
                Aguardando {neededRole === "waiter" ? "garçom" : "entregador"} disponível
              </strong>
            )}
          </div>
        )}
        {order.status === "ready" && order.fulfillment === "pickup" && (
          <div className="font-semibold text-[var(--kg-text)]">Cliente avisado: pronto para retirar no balcão.</div>
        )}
      </dl>

      {/* Detalhe: telefone, pagamento, observações e avaliação só aqui. */}
      <details className="mt-2.5 min-w-0 rounded-xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3.5">
        <summary className="flex min-h-11 cursor-pointer items-center text-base font-bold text-[var(--kg-text)]">
          Detalhes do pedido
        </summary>
        <dl className="grid min-w-0 gap-x-6 gap-y-1.5 break-words pb-3 text-base leading-relaxed text-[var(--kg-text)] sm:grid-cols-2">
          <div>
            Telefone do cliente:{" "}
            {customerContact ? (
              phoneDigits.length >= 8 ? (
                <a href={`tel:${phoneDigits}`} className="font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-2">
                  {customerContact}
                </a>
              ) : (
                <strong>{customerContact}</strong>
              )
            ) : (
              <span className="text-[var(--kg-muted)]">não informado</span>
            )}
          </div>
          <div>
            Pagamento: <strong>{order.payment_method ? PAYMENT_LABELS[order.payment_method] : "—"}</strong>
            {order.delivery_fee_cents > 0 ? ` · taxa ${formatBRL(order.delivery_fee_cents)}` : ""}
            {` · subtotal ${formatBRL(order.subtotal_cents)}`}
          </div>
          {order.notes && <div className="italic">Obs. do pedido: {order.notes}</div>}
          {order.status === "cancelled" && (
            <div className="text-[var(--kg-status-late-fg)]">
              Cancelado{" "}
              {order.cancelled_by === "customer"
                ? "pelo cliente"
                : order.cancelled_by === "restaurant"
                  ? "pelo restaurante"
                  : ""}
              {order.cancel_reason ? ` · motivo: ${order.cancel_reason}` : ""}
            </div>
          )}
          {order.rating !== null && order.rating !== undefined && (
            <div>
              Avaliação do cliente:{" "}
              <span className="text-[var(--kg-status-new-fg)]" aria-label={`${order.rating} de 5 estrelas`}>
                {"★".repeat(order.rating)}
                <span className="text-[var(--kg-faint)]">{"★".repeat(5 - order.rating)}</span>
              </span>
              {order.rating_comment ? <span className="italic"> — &ldquo;{order.rating_comment}&rdquo;</span> : null}
            </div>
          )}
        </dl>
      </details>

      {order.status !== "completed" && order.status !== "cancelled" && (
        <p className="mt-2.5 break-words rounded-xl border border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] px-3.5 py-2.5 text-base font-bold text-[var(--kg-status-new-fg)]">
          {nextStepLabel(order, assignee?.display_name ?? assignee?.invited_email ?? null)}
        </p>
      )}
      {actions.length > 0 && (
        <div className="mt-3 flex min-w-0 flex-wrap items-stretch gap-2.5">
          {BUTTON_ACTIONS.filter((a) => actions.includes(a)).map((action) => (
            <form key={action} action={operateOrderAction} className="min-w-0 flex-1 basis-40">
              <input type="hidden" name="order_id" value={order.id} />
              <input type="hidden" name="action" value={action} />
              <input type="hidden" name="back_to" value="/manager/orders" />
              <Button
                type="submit"
                className="min-h-12 w-full whitespace-normal break-words px-4 text-base"
                variant={action === "decline_assignment" || action === "nudge" ? "secondary" : "primary"}
              >
                {action === "accept_assignment"
                  ? role === "courier"
                    ? "Aceitar e indo entregar"
                    : "Aceitar e indo levar"
                  : action === "complete" && order.fulfillment === "pickup"
                    ? "Entregue no balcão"
                    : ORDER_ACTION_LABELS[action]}
              </Button>
            </form>
          ))}
          {actions.includes("cancel") && (
            <ManagerCancelOrder orderId={order.id} shortCode={order.short_code} />
          )}
        </div>
      )}
      {order.status === "ready" && neededRole && canReassign && !order.delivery_started_at && (
        <form action={reassignOrderAction} className="mt-3 flex min-w-0 flex-wrap items-end gap-2">
          <input type="hidden" name="order_id" value={order.id} />
          <label className="kg-label min-w-0 flex-1 basis-48">
            {neededRole === "waiter" ? "Garçom responsável" : "Entregador responsável"}
            <select
              name="member_id"
              defaultValue={order.assigned_member_id ?? ""}
              className="kg-input"
            >
              <option value="">Aguardando (sem responsável)</option>
              {candidates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name ?? m.invited_email ?? "Equipe"} ({AVAILABILITY_LABELS[m.availability]})
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary" className="min-h-12 shrink-0 px-5 text-base">
            Reatribuir
          </Button>
        </form>
      )}
    </Card>
  );
}

/**
 * FOOD MANAGER - Pedidos (FOOD ORDER), Sprint 3 Parte C.
 * A lista ABRE nos abertos (recebido/aceito/preparando/pronto);
 * fechados (concluído/cancelado) ficam na aba própria, sem misturar
 * com a fila. Busca (código/nome/telefone) e filtro por tipo rodam
 * sobre o conjunto já carregado via searchParams — sem consulta
 * extra (ver modules/orders/list-view). Telefone só no detalhe.
 * Polling leve (Sprint 1) e alerta global intactos; ações, matriz
 * allowedOrderActions, cancelamento com modal e reatribuição idem.
 */
export default async function ManagerOrdersPage({
  searchParams,
}: {
  searchParams: { aba?: string; status?: string; tipo?: string; q?: string; error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const filter: OrderListFilter = parseOrderListParams(searchParams);

  let orders: Awaited<ReturnType<typeof listOrders>> = [];
  let loadError: string | null = null;
  try {
    // Sem status: abertos + fechados recentes numa carga (abas com
    // contagem real). Com status: a lista daquele status, como antes.
    orders = await listOrders(client, manager.tenantId, filter.status);
  } catch {
    loadError =
      "Não foi possível carregar os pedidos. Se as migrations 0016/0019/0020 ainda não foram aplicadas ao vivo, aplique-as no SQL Editor do Supabase.";
  }
  const members = await listTeamMembers(client, manager.tenantId).catch(() => [] as TeamMember[]);
  const canReassign = ["owner", "manager", "staff"].includes(manager.role);
  const grouped = groupOrders(orders);
  const visible = filterOrders(orders, filter);
  const newCount = orders.filter((o) => o.status === "received").length;
  const hasSearchOrFilter = Boolean(filter.query || filter.fulfillment || filter.status);
  const groupLabel = filter.group === "abertos" ? "Pedidos abertos" : "Pedidos fechados";

  const tabHref = (group: OrderGroup) =>
    orderListHref({ group, fulfillment: filter.fulfillment, query: filter.query });

  return (
    <div className={`${pageIdentityClass("queue")} flex min-w-0 flex-col gap-3`}>
      <IdentityHeader
        identity="queue"
        title="Pedidos"
        subtitle="Abertos primeiro; concluídos e cancelados em Fechados."
      >
        {newCount > 0 && (
          <p
            className="max-w-full break-words rounded-full bg-amber-700 px-3.5 py-2 text-center text-sm font-extrabold text-white"
            role="status"
          >
            {newCount} {newCount === 1 ? "novo" : "novos"} aguardando aceite
          </p>
        )}
      </IdentityHeader>

      {/* Som numa linha discreta, sem cartão dentro de cartão. */}
      <OrdersAutoRefresh
        tenantId={manager.tenantId}
        orderIds={orders.map((o) => o.id)}
        newOrderIds={orders.filter((o) => o.status === "received").map((o) => o.id)}
        initialSignature={filter.status === null ? openOrdersSignature(orders, Date.now()) : null}
      />

      {searchParams.saved === "1" && <div className="kg-alert-ok" role="status">Pedido atualizado.</div>}
      {searchParams.saved === "nudged" && <div className="kg-alert-ok" role="status">Cozinha e atendimento avisados.</div>}
      {searchParams.error && (
        <div className="kg-alert-error" role="alert">
          {searchParams.error === "transition"
            ? "Essa mudança de status não é permitida a partir do estado atual."
            : searchParams.error === "role"
              ? "Sua função não pode fazer essa ação aqui. Use a sua tela de operação."
              : "Não foi possível atualizar o pedido. Tente de novo."}
        </div>
      )}
      {loadError && <div className="kg-alert-warn" role="alert">{loadError}</div>}

      <nav
        className="grid w-full min-w-0 grid-cols-2 gap-1 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] p-1"
        aria-label="Pedidos abertos ou fechados"
      >
        {ORDER_GROUPS.map((group) => (
          <Link
            key={group.value}
            href={tabHref(group.value)}
            aria-current={filter.group === group.value ? "page" : undefined}
            className={`flex min-h-12 min-w-0 items-center justify-center break-words rounded-xl border px-2 py-2 text-center text-base font-extrabold leading-tight ${
              filter.group === group.value
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-transparent bg-[var(--kg-surface)] text-[var(--kg-text)]"
            }`}
          >
            {group.label}
            {filter.status === null ? ` (${grouped[group.value].length})` : ""}
          </Link>
        ))}
      </nav>

      <form action="/manager/orders" method="get" className="flex w-full min-w-0 items-center gap-2" role="search">
        {filter.group === "fechados" && !filter.status && <input type="hidden" name="aba" value="fechados" />}
        {filter.status && <input type="hidden" name="status" value={filter.status} />}
        {filter.fulfillment && <input type="hidden" name="tipo" value={filter.fulfillment} />}
        <label className="min-w-0 flex-1">
          <span className="sr-only">Buscar pedido por código, nome ou telefone</span>
          <Input
            name="q"
            type="search"
            defaultValue={filter.query}
            maxLength={80}
            placeholder="Código, nome ou telefone"
            className="min-h-12 w-full min-w-0"
          />
        </label>
        <Button type="submit" className="min-h-12 shrink-0 px-5 text-base">Buscar</Button>
        {filter.query && (
          <Link
            href={orderListHref({ group: filter.group, status: filter.status, fulfillment: filter.fulfillment })}
            className={`${chipClass(false)} min-h-12`}
          >
            Limpar
          </Link>
        )}
      </form>
      <p className="-mt-1 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
        Busca nesta lista; o telefone só aparece em &ldquo;Detalhes do pedido&rdquo;.
      </p>

      {/* Status + tipo numa rolagem horizontal CONTIDA: rola a
          fileira de chips, nunca a página. */}
      <nav
        className="-my-1 flex w-full min-w-0 items-center gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Filtrar por status e tipo"
      >
        <span className="shrink-0 text-sm font-bold text-[var(--kg-muted)]" aria-hidden="true">Status</span>
        <Link
          href={orderListHref({ group: filter.group, fulfillment: filter.fulfillment, query: filter.query })}
          aria-current={filter.status === null ? "page" : undefined}
          className={chipClass(filter.status === null)}
        >
          Todos
        </Link>
        {GROUP_STATUSES[filter.group].map((status) => (
          <Link
            key={status}
            href={orderListHref({ group: filter.group, status, fulfillment: filter.fulfillment, query: filter.query })}
            aria-current={filter.status === status ? "page" : undefined}
            className={chipClass(filter.status === status)}
          >
            {STATUS_CHIP_LABELS[status]}
          </Link>
        ))}
        <span className="h-6 w-px shrink-0 bg-[var(--kg-surface-2)]" aria-hidden="true" />
        <span className="shrink-0 text-sm font-bold text-[var(--kg-muted)]" aria-hidden="true">Tipo</span>
        {TYPE_FILTERS.map((type) => (
          <Link
            key={type.label}
            href={orderListHref({ group: filter.group, status: filter.status, fulfillment: type.value, query: filter.query })}
            aria-current={filter.fulfillment === type.value ? "page" : undefined}
            className={chipClass(filter.fulfillment === type.value)}
          >
            {type.label}
          </Link>
        ))}
      </nav>

      <section aria-label={groupLabel} className="flex flex-col gap-3">
        <h2 className="kg-section-title">
          {groupLabel} ({visible.length})
        </h2>
        {visible.length === 0 && !loadError ? (
          <div className="kg-empty">
            {hasSearchOrFilter ? (
              <>
                <p className="text-base font-bold text-[var(--kg-text)]">Nenhum pedido encontrado com essa busca ou filtro.</p>
                <p className="mt-1">Confira o código, nome ou telefone, ou limpe a busca para ver a fila inteira.</p>
                <p className="mt-3">
                  <Link href={orderListHref({ group: filter.group })} className={chipClass(false)}>
                    Limpar busca e filtros
                  </Link>
                </p>
              </>
            ) : filter.group === "abertos" ? (
              <>
                <p className="text-base font-bold text-[var(--kg-text)]">Nenhum pedido aberto agora.</p>
                <p className="mt-1">
                  Compartilhe o link do cardápio ou o QR Code das mesas para receber o primeiro. Quando
                  chegar, ele aparece aqui no topo da fila e apita.
                </p>
              </>
            ) : (
              <>
                <p className="text-base font-bold text-[var(--kg-text)]">Nenhum pedido fechado recente.</p>
                <p className="mt-1">Pedidos concluídos e cancelados aparecem aqui, fora da fila de operação.</p>
              </>
            )}
          </div>
        ) : (
          visible.map((order) => (
            <OrderCard
              key={order.id}
              order={toOrderListItem(order)}
              customerContact={order.customer_contact}
              members={members}
              role={manager.role}
              memberId={manager.member.id}
              canReassign={canReassign}
            />
          ))
        )}
      </section>
      <p className="break-words text-sm text-[var(--kg-muted)]">
        Pagamento registrado; cobrança direta com o cliente.
      </p>
    </div>
  );
}
