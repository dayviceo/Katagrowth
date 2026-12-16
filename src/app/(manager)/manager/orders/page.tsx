// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime } from "@/lib/format";
import { listOrders } from "@/modules/orders/service";
import {
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  type OrderStatus,
  type OrderWithItems,
} from "@/modules/orders/types";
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
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

const FILTERS: { value: OrderStatus | null; label: string }[] = [
  { value: null, label: "Todos" },
  { value: "received", label: "Novos" },
  { value: "accepted", label: "Aceitos" },
  { value: "preparing", label: "Preparando" },
  { value: "ready", label: "Prontos" },
  { value: "completed", label: "Concluídos" },
  { value: "cancelled", label: "Cancelados" },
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

/** Cores de status consistentes em todo o sistema (UX/UI 2026-12-16). */
/** Faixa lateral por status: a fila se lê pela cor antes do texto. */
const STATUS_STRIPE: Record<OrderStatus, string> = {
  received: "border-l-amber-600",
  accepted: "border-l-ink-300",
  preparing: "border-l-amber-600",
  ready: "border-l-brand-600",
  completed: "border-l-ink-200",
  cancelled: "border-l-red-600",
};

const STATUS_BADGE: Record<OrderStatus, string> = {
  received: "bg-amber-700 text-white",
  accepted: "bg-sky-100 text-sky-900",
  preparing: "bg-amber-100 text-amber-900",
  ready: "bg-violet-100 text-violet-900",
  completed: "bg-ink-100 text-ink-800",
  cancelled: "bg-red-100 text-red-800",
};

function OrderCard({
  order,
  members,
  role,
  memberId,
  canReassign,
}: {
  order: OrderWithItems;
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
  return (
    <Card className={`border-l-4 ${STATUS_STRIPE[order.status]} ${isNew ? "ring-2 ring-amber-300" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="kg-section-title">
            {order.short_code ?? "Pedido"}{" "}
            <span className={`kg-badge ml-1 align-middle ${STATUS_BADGE[order.status]}`}>
              {ORDER_STATUS_LABELS[order.status]}
            </span>
          </p>
          <p className="mt-2 inline-flex max-w-full rounded-2xl bg-ink-900 px-3.5 py-1.5 text-base font-extrabold tracking-wide text-white">
            {order.fulfillment === "table"
              ? `MESA ${order.table_number ?? "?"} — entregar na mesa${order.table_selection === "manual" ? " (mesa escolhida pelo cliente — conferir)" : ""}`
              : order.fulfillment === "delivery"
                ? "DELIVERY"
                : "RETIRADA NO BALCÃO"}
          </p>
          <p className="mt-1.5 text-sm font-medium text-ink-600">{formatDateTime(order.created_at)}</p>
        </div>
        <p className="text-2xl font-extrabold tabular-nums tracking-tight text-ink-950">{formatBRL(order.total_cents)}</p>
      </div>

      <ul className="mt-2.5 flex flex-col gap-1.5 border-t border-ink-100 pt-2.5 text-base">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="font-semibold">
              {item.quantity}x {item.product_name ?? "Item"}
            </span>{" "}
            <span className="text-ink-600">
              ({formatBRL((item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity)})
            </span>
            {item.addons.map((a) => (
              <p key={a.id} className="pl-4 text-sm text-ink-700">
                + {a.addon_name ?? "Adicional"}
                {a.price_cents > 0 ? ` (${formatBRL(a.price_cents)})` : ""}
              </p>
            ))}
            {item.note && <p className="pl-4 text-sm font-semibold italic text-amber-900">Obs.: {item.note}</p>}
          </li>
        ))}
      </ul>

      <dl className="mt-2.5 grid gap-x-6 gap-y-1.5 break-words border-t border-ink-100 pt-2.5 text-base leading-relaxed text-ink-800 sm:grid-cols-2">
        {order.customer_name && (
          <div>
            Cliente: <strong>{order.customer_name}</strong>
            {order.customer_contact ? ` · ${order.customer_contact}` : ""}
          </div>
        )}
        {order.fulfillment === "delivery" && order.delivery_address && (
          <div>
            Endereço: <strong>{order.delivery_address}</strong>
            {order.address_reference ? ` (${order.address_reference})` : ""}
          </div>
        )}
        <div>
          Pagamento: <strong>{order.payment_method ? PAYMENT_LABELS[order.payment_method] : "—"}</strong>
          {order.delivery_fee_cents > 0 ? ` · taxa ${formatBRL(order.delivery_fee_cents)}` : ""}
          {` · subtotal ${formatBRL(order.subtotal_cents)}`}
        </div>
        {order.notes && <div className="italic">Obs. do pedido: {order.notes}</div>}
        {order.status === "ready" && order.fulfillment !== "pickup" && (
          <div>
            {assignee ? (
              <>
                Responsável: <strong>{assignee.display_name ?? assignee.invited_email ?? "Equipe"}</strong>
                {order.delivery_started_at ? " · já saiu para entregar" : " · aguardando sair"}
              </>
            ) : (
              <strong className="text-amber-900">
                Aguardando {neededRole === "waiter" ? "garçom" : "entregador"} disponível
              </strong>
            )}
          </div>
        )}
        {order.status === "ready" && order.fulfillment === "pickup" && (
          <div className="font-semibold text-ink-900">Cliente avisado: pronto para retirar no balcão.</div>
        )}
        {order.status === "cancelled" && (
          <div className="text-red-700">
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
            <span className="text-amber-700" aria-label={`${order.rating} de 5 estrelas`}>
              {"★".repeat(order.rating)}
              <span className="text-ink-300">{"★".repeat(5 - order.rating)}</span>
            </span>
            {order.rating_comment ? <span className="italic"> — &ldquo;{order.rating_comment}&rdquo;</span> : null}
          </div>
        )}
      </dl>

      {order.status !== "completed" && order.status !== "cancelled" && (
        <p className="mt-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-base font-bold text-amber-950">
          {nextStepLabel(order, assignee?.display_name ?? assignee?.invited_email ?? null)}
        </p>
      )}
      {actions.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          {BUTTON_ACTIONS.filter((a) => actions.includes(a)).map((action) => (
            <form key={action} action={operateOrderAction}>
              <input type="hidden" name="order_id" value={order.id} />
              <input type="hidden" name="action" value={action} />
              <input type="hidden" name="back_to" value="/manager/orders" />
              <Button
                type="submit"
                className="min-h-12 px-6 text-base"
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
        <form action={reassignOrderAction} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="order_id" value={order.id} />
          <label className="kg-label min-w-0 flex-1 basis-56">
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
          <Button type="submit" variant="secondary">
            Reatribuir
          </Button>
        </form>
      )}
    </Card>
  );
}

/**
 * FOOD MANAGER - Pedidos (FOOD ORDER).
 * Lista do tenant da sessao (RLS), atualizacao por polling curto,
 * detalhe completo e avanco de status com historico/auditoria.
 */
export default async function ManagerOrdersPage({
  searchParams,
}: {
  searchParams: { status?: string; error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const status = FILTERS.some((f) => f.value === searchParams.status)
    ? (searchParams.status as OrderStatus)
    : null;

  let orders: OrderWithItems[] = [];
  let loadError: string | null = null;
  try {
    orders = await listOrders(client, manager.tenantId, status);
  } catch {
    loadError =
      "Não foi possível carregar os pedidos. Se as migrations 0016/0019/0020 ainda não foram aplicadas ao vivo, aplique-as no SQL Editor do Supabase.";
  }
  const members = await listTeamMembers(client, manager.tenantId).catch(() => [] as TeamMember[]);
  const canReassign = ["owner", "manager", "staff"].includes(manager.role);
  const newCount = orders.filter((o) => o.status === "received").length;

  return (
    <div className={`${pageIdentityClass("queue")} flex flex-col gap-4`}>
      <IdentityHeader
        identity="queue"
        title="Pedidos"
        subtitle="Delivery, retirada e mesa (QR ou escolhida). Cada função opera o que é dela: garçom aceita e leva à mesa, entregador aceita e entrega o delivery, cozinha prepara. Pedido novo apita em qualquer aba. Atualiza sozinho quando algo muda."
      >
        <div className="flex max-w-sm flex-col items-stretch gap-2">
          {newCount > 0 && (
            <p className="rounded-2xl bg-amber-700 px-4 py-2.5 text-center text-base font-extrabold text-white" role="status">
              {newCount} novo(s) nesta lista, aguardando aceite
            </p>
          )}
          <div className="rounded-2xl border border-ink-200 bg-white px-3 py-2">
            <OrdersAutoRefresh
              tenantId={manager.tenantId}
              orderIds={orders.map((o) => o.id)}
              newOrderIds={orders.filter((o) => o.status === "received").map((o) => o.id)}
              initialSignature={status === null ? openOrdersSignature(orders, Date.now()) : null}
            />
          </div>
        </div>
      </IdentityHeader>

      <nav className="flex flex-wrap gap-2" aria-label="Filtrar por status">
        {FILTERS.map((filter) => (
          <Link
            key={filter.label}
            href={filter.value ? `/manager/orders?status=${filter.value}` : "/manager/orders"}
            aria-current={status === filter.value ? "page" : undefined}
            className={`kg-chip min-h-11 px-4 ${status === filter.value ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 bg-white text-ink-800"}`}
          >
            {filter.label}
          </Link>
        ))}
      </nav>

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

      {orders.length === 0 && !loadError ? (
        <div className="kg-empty">
          <p className="text-base font-bold text-ink-800">Nenhum pedido {status ? "neste status" : "ainda"}.</p>
          <p className="mt-1">
            Compartilhe o link do cardápio ou o QR Code das mesas para receber o primeiro. Quando chegar,
            ele aparece aqui no topo da fila e apita.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              members={members}
              role={manager.role}
              memberId={manager.member.id}
              canReassign={canReassign}
            />
          ))}
        </div>
      )}
      <p className="text-sm text-ink-600">
        Tipos: {Object.values(FULFILLMENT_LABELS).join(" · ")}. Pagamento é registrado e cobrado direto com o cliente.
      </p>
    </div>
  );
}
