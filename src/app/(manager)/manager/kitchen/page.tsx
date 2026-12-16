// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/manager";
import { canAdvanceKitchen, roleHomePath } from "@/lib/auth/roles";
import { formatDateTime } from "@/lib/format";
import { createSessionClient } from "@/lib/supabase/server";
import { listOrders } from "@/modules/orders/service";
import { ORDER_STATUS_LABELS, type OrderWithItems } from "@/modules/orders/types";
import { nextStepLabel } from "@/modules/orders/operation";
import { getOperationSettings, listTeamMembers } from "@/modules/team/service";
import { OperationAutoRefresh } from "@/modules/team/components/OperationAutoRefresh";
import { advanceKitchenAction } from "@/app/(manager)/manager/kitchen/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/**
 * EQUIPE E OPERACAO - painel da cozinha (TV/notebook/celular).
 * Cards grandes legiveis de longe, colunas Novos -> Preparando ->
 * Prontos, tipo em destaque. Botoes conforme o fluxo do dono
 * (manual/automatico). Ao marcar pronto, garcom/entregador disponivel
 * e atribuido automaticamente; retirada avisa o cliente no balcao.
 */

function elapsedLabel(createdAt: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(createdAt)) / 60000));
  if (minutes < 1) return "agora";
  if (minutes < 60) return `ha ${minutes} min`;
  return `ha ${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}`;
}

function typeLabel(order: OrderWithItems): { text: string; className: string } {
  if (order.fulfillment === "table") {
    return {
      text: `MESA ${order.table_number ?? "?"}${order.table_selection === "manual" ? " (conferir)" : ""}`,
      className: "bg-blue-600 text-white",
    };
  }
  if (order.fulfillment === "delivery") return { text: "DELIVERY", className: "bg-purple-600 text-white" };
  return { text: "RETIRADA", className: "bg-orange-500 text-white" };
}

function KitchenCard({
  order,
  assigneeName,
  kitchenFlow,
}: {
  order: OrderWithItems;
  assigneeName: string | null;
  kitchenFlow: "manual" | "auto";
}) {
  const type = typeLabel(order);
  const intent =
    order.status === "received"
      ? { value: "accept", label: kitchenFlow === "auto" ? "Aceitar e preparar" : "Aceitar" }
      : order.status === "accepted"
        ? { value: "prepare", label: "Comecar preparo" }
        : order.status === "preparing"
          ? { value: "ready", label: "Pronto!" }
          : order.status === "ready" && order.fulfillment === "pickup"
            ? { value: "pickup_done", label: "Entregue no balcao" }
            : null;
  return (
    <Card className={order.status === "received" ? "border-green-500 ring-2 ring-green-200" : ""}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`rounded-full px-3 py-1 text-base font-bold ${type.className}`}>{type.text}</span>
        <span className="text-sm font-semibold text-neutral-500">
          {order.short_code ?? ""} · {ORDER_STATUS_LABELS[order.status]} · {elapsedLabel(order.created_at)}
        </span>
      </div>
      <ul className="mt-3 flex flex-col gap-1.5 text-lg">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="font-bold">
              {item.quantity}x {item.product_name ?? "Item"}
            </span>
            {item.addons.map((a) => (
              <span key={a.id} className="block pl-5 text-base text-neutral-600">
                + {a.addon_name ?? "Adicional"}
              </span>
            ))}
            {item.note && <span className="block pl-5 text-base font-semibold italic text-amber-800">Obs.: {item.note}</span>}
          </li>
        ))}
      </ul>
      {order.notes && <p className="mt-2 text-base italic text-amber-800">Obs. do pedido: {order.notes}</p>}
      <p className="mt-2 text-sm text-neutral-500">
        {order.customer_name ? `${order.customer_name} · ` : ""}
        {formatDateTime(order.created_at)}
      </p>
      {order.status === "ready" && order.fulfillment !== "pickup" && (
        <p className="mt-3 rounded-xl bg-neutral-100 px-3 py-2 text-base font-semibold">
          {assigneeName
            ? order.delivery_started_at
              ? `${assigneeName} esta levando.`
              : `${assigneeName} foi chamado para levar.`
            : order.fulfillment === "table"
              ? "Aguardando garcom disponivel..."
              : "Aguardando entregador disponivel..."}
        </p>
      )}
      {order.status === "ready" && order.fulfillment === "pickup" && (
        <p className="mt-3 rounded-xl bg-orange-50 px-3 py-2 text-base font-semibold text-orange-900">
          Cliente avisado: pronto para retirar no balcao.
        </p>
      )}
      <p className="mt-3 rounded-xl bg-neutral-100 px-3 py-2 text-base font-semibold">
        {nextStepLabel(order, assigneeName)}
      </p>
      {intent && (
        <form action={advanceKitchenAction} className="mt-4">
          <input type="hidden" name="order_id" value={order.id} />
          <input type="hidden" name="intent" value={intent.value} />
          <Button type="submit" className="w-full px-5 py-3.5 text-lg">
            {intent.label}
          </Button>
        </form>
      )}
    </Card>
  );
}

export default async function KitchenPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  if (!canAdvanceKitchen(manager.role)) redirect(roleHomePath(manager.role));
  const client = createSessionClient();
  let orders: OrderWithItems[] = [];
  let loadError: string | null = null;
  try {
    orders = await listOrders(client, manager.tenantId);
  } catch {
    loadError = "Nao foi possivel carregar os pedidos. Se a migration 0020 ainda nao foi aplicada, aplique-a no SQL Editor.";
  }
  const settings = await getOperationSettings(client, manager.tenantId).catch(() => null);
  const kitchenFlow = settings?.kitchenFlow ?? "manual";
  const members = await listTeamMembers(client, manager.tenantId).catch(() => []);
  const memberName = new Map(members.map((m) => [m.id, m.display_name ?? m.invited_email ?? "Equipe"]));

  const columns: { title: string; orders: OrderWithItems[]; empty: string }[] = [
    {
      title: "Novos",
      orders: orders.filter((o) => o.status === "received" || o.status === "accepted"),
      empty: "Nenhum pedido novo.",
    },
    {
      title: "Preparando",
      orders: orders.filter((o) => o.status === "preparing"),
      empty: "Nada no preparo.",
    },
    {
      title: "Prontos",
      orders: orders.filter((o) => o.status === "ready"),
      empty: "Nenhum pedido pronto aguardando.",
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Cozinha</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Fluxo {kitchenFlow === "auto" ? "automatico (aceitar ja prepara)" : "manual (aceitar, preparando, pronto)"}.
            Ao marcar pronto, {settings?.autoAssign === false ? "a atribuicao automatica esta desligada." : "garcom/entregador disponivel e chamado automaticamente."}{" "}
            Atualiza sozinho; ideal para TV ou notebook na cozinha.
          </p>
        </div>
        <OperationAutoRefresh
          tenantId={manager.tenantId}
          watchIds={orders.filter((o) => o.status === "received").map((o) => o.id)}
          label="Pedido novo na cozinha!"
          intervalMs={8000}
        />
      </div>

      {searchParams.saved === "1" && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">Pedido atualizado.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">
            {searchParams.error === "transition"
              ? "Esse pedido mudou de estado. O painel ja foi atualizado."
              : "Nao foi possivel atualizar. Se for ao marcar pronto, confira se a migration 0020 foi aplicada."}
          </p>
        </Card>
      )}
      {loadError && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">{loadError}</p>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {columns.map((column) => (
          <section key={column.title} aria-label={column.title}>
            <h2 className="text-xl font-bold">
              {column.title} <span className="text-neutral-400">({column.orders.length})</span>
            </h2>
            <div className="mt-3 flex flex-col gap-4">
              {column.orders.length === 0 ? (
                <Card>
                  <p className="text-sm text-neutral-600">{column.empty}</p>
                </Card>
              ) : (
                column.orders.map((order) => (
                  <KitchenCard
                    key={order.id}
                    order={order}
                    kitchenFlow={kitchenFlow}
                    assigneeName={order.assigned_member_id ? (memberName.get(order.assigned_member_id) ?? "Equipe") : null}
                  />
                ))
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
