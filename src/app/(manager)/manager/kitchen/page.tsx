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
import { openOrdersSignature } from "@/modules/orders/polling";
import { advanceKitchenAction } from "@/app/(manager)/manager/kitchen/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

/**
 * EQUIPE E OPERACAO - painel da cozinha (TV/notebook/celular).
 * Cards grandes legiveis de longe, colunas Novos -> Preparando ->
 * Prontos, tipo em destaque. Botoes conforme o fluxo do dono
 * (manual/automatico). Ao marcar pronto, garcom/entregador disponivel
 * e atribuido automaticamente; retirada avisa o cliente no balcao.
 *
 * Sprint 2 Confianca P1 (Parte B): leitura de longe e tamanho +
 * contraste medido (WCAG), nao so cor. Titulo de coluna 30px branco
 * sobre ink-950 (18.52:1), descricao 18px branca (18.52:1), itens
 * 24px brancos sobre ink-900 (16.53:1), proximo passo ink-950 sobre
 * amber-400 (11.09:1). A paleta ja era de alto contraste; a
 * divergencia video x CSS era tamanho pequeno + sessao/cache velho
 * (ver service worker v3) e o fade do main, removido no layout.
 */

function elapsedMinutes(createdAt: string): number {
  return Math.max(0, Math.floor((Date.now() - Date.parse(createdAt)) / 60000));
}

function elapsedLabel(createdAt: string): string {
  const minutes = elapsedMinutes(createdAt);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  return `há ${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}`;
}

function typeLabel(order: OrderWithItems): { text: string; className: string } {
  if (order.fulfillment === "table") {
    return {
      text: `MESA ${order.table_number ?? "?"}${order.table_selection === "manual" ? " (conferir)" : ""}`,
      className: "bg-white text-ink-950",
    };
  }
  if (order.fulfillment === "delivery") return { text: "DELIVERY", className: "bg-brand-600 text-white" };
  return { text: "RETIRADA", className: "bg-amber-400 text-ink-950" };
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
        ? { value: "prepare", label: "Começar preparo" }
        : order.status === "preparing"
          ? { value: "ready", label: "Pronto!" }
          : order.status === "ready" && order.fulfillment === "pickup"
            ? { value: "pickup_done", label: "Entregue no balcão" }
            : null;
  const waiting = elapsedMinutes(order.created_at);
  return (
    <Card className={order.status === "received" ? "border-amber-400 ring-2 ring-amber-400/40" : ""}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`rounded-full px-5 py-2 text-xl font-extrabold tracking-wide ${type.className}`}>{type.text}</span>
        <span
          className={`rounded-full px-3.5 py-1.5 text-lg font-extrabold tabular-nums ${
            waiting >= 20
              ? "bg-red-600 text-white"
              : waiting >= 10
                ? "bg-amber-400 text-ink-950"
                : "bg-ink-800 text-white"
          }`}
        >
          {elapsedLabel(order.created_at)}
        </span>
      </div>
      <p className="mt-2.5 text-lg font-bold text-ink-100">
        {order.short_code ?? ""} · {ORDER_STATUS_LABELS[order.status]}
      </p>
      <ul className="mt-3 flex flex-col gap-2.5 text-2xl leading-snug text-white">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="font-bold">
              {item.quantity}x {item.product_name ?? "Item"}
            </span>
            {item.addons.map((a) => (
              <span key={a.id} className="block pl-7 text-xl font-semibold text-ink-100">
                + {a.addon_name ?? "Adicional"}
              </span>
            ))}
            {item.note && <span className="block pl-7 text-xl font-bold italic text-amber-300">Obs.: {item.note}</span>}
          </li>
        ))}
      </ul>
      {order.notes && <p className="mt-2.5 text-xl font-bold italic text-amber-300">Obs. do pedido: {order.notes}</p>}
      <p className="mt-2.5 text-lg font-medium text-ink-100">
        {order.customer_name ? `${order.customer_name} · ` : ""}
        {formatDateTime(order.created_at)}
      </p>
      {order.status === "ready" && order.fulfillment !== "pickup" && (
        <p className="mt-3 rounded-xl bg-ink-800 px-3.5 py-3 text-xl font-bold text-white">
          {assigneeName
            ? order.delivery_started_at
              ? `${assigneeName} está levando.`
              : `${assigneeName} foi chamado para levar.`
            : order.fulfillment === "table"
              ? "Aguardando garçom disponível…"
              : "Aguardando entregador disponível…"}
        </p>
      )}
      {order.status === "ready" && order.fulfillment === "pickup" && (
        <p className="mt-3 rounded-xl bg-ink-800 px-3.5 py-3 text-xl font-bold text-white">
          Cliente avisado: pronto para retirar no balcão.
        </p>
      )}
      <p className="mt-3 rounded-xl bg-amber-400 px-3.5 py-3 text-xl font-extrabold text-ink-950">
        {nextStepLabel(order, assigneeName)}
      </p>
      {intent && (
        <form action={advanceKitchenAction} className="mt-4">
          <input type="hidden" name="order_id" value={order.id} />
          <input type="hidden" name="intent" value={intent.value} />
          <Button type="submit" pendingLabel="Atualizando…" className="min-h-16 w-full px-5 py-4 text-2xl">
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
    loadError = "Não foi possível carregar os pedidos. Se a migration 0020 ainda não foi aplicada, aplique-a no SQL Editor.";
  }
  const settings = await getOperationSettings(client, manager.tenantId).catch(() => null);
  const kitchenFlow = settings?.kitchenFlow ?? "manual";
  const members = await listTeamMembers(client, manager.tenantId).catch(() => []);
  const memberName = new Map(members.map((m) => [m.id, m.display_name ?? m.invited_email ?? "Equipe"]));

  const columns: { title: string; dot: string; orders: OrderWithItems[]; empty: string }[] = [
    {
      title: "Novos",
      dot: "bg-amber-400",
      orders: orders.filter((o) => o.status === "received" || o.status === "accepted"),
      empty: "Nenhum pedido novo.",
    },
    {
      title: "Preparando",
      dot: "bg-white",
      orders: orders.filter((o) => o.status === "preparing"),
      empty: "Nada no preparo.",
    },
    {
      title: "Prontos",
      dot: "bg-brand-300",
      orders: orders.filter((o) => o.status === "ready"),
      empty: "Nenhum pedido pronto aguardando retirada.",
    },
  ];

  return (
    <div className={`${pageIdentityClass("tv")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="tv"
        title="Cozinha"
        subtitle={`Fluxo ${kitchenFlow === "auto" ? "automático: aceitar já prepara" : "manual: aceitar → preparando → pronto"}. Ao marcar pronto, ${
          settings?.autoAssign === false
            ? "a atribuição automática está desligada."
            : "garçom/entregador disponível é chamado automaticamente."
        }`}
      >
        <div className="flex max-w-sm flex-col items-stretch gap-2">
          <p className="rounded-2xl bg-amber-400 px-4 py-3 text-center text-lg font-extrabold text-ink-950" role="status">
            {columns[0].orders.length} novo(s) · {columns[1].orders.length} preparando · {columns[2].orders.length} pronto(s)
          </p>
          <div className="rounded-2xl bg-white px-3 py-2">
            <OperationAutoRefresh
              tenantId={manager.tenantId}
              watchIds={orders.filter((o) => o.status === "received").map((o) => o.id)}
              label="Pedido novo na cozinha!"
              intervalMs={8000}
              initialSignature={openOrdersSignature(orders, Date.now())}
            />
          </div>
        </div>
      </IdentityHeader>

      {searchParams.saved === "1" && <div className="kg-alert-ok text-base" role="status">Pedido atualizado.</div>}
      {searchParams.error && (
        <div className="kg-alert-error text-base" role="alert">
          {searchParams.error === "transition"
            ? "Esse pedido mudou de estado. O painel já foi atualizado."
            : "Não foi possível atualizar. Se for ao marcar pronto, confira se a migration 0020 foi aplicada."}
        </div>
      )}
      {loadError && <div className="kg-alert-warn text-base" role="alert">{loadError}</div>}

      <div className="grid gap-5 lg:grid-cols-3">
        {columns.map((column) => (
          <section key={column.title} aria-label={column.title}>
            <h2 className="flex items-center gap-3 text-3xl font-extrabold tracking-tight text-white">
              <span className={`h-4 w-4 shrink-0 rounded-full ${column.dot}`} aria-hidden="true" />
              {column.title}
              <span className="rounded-full bg-white px-3 py-0.5 text-lg font-extrabold tabular-nums text-ink-950">
                {column.orders.length}
              </span>
            </h2>
            <div className="mt-3 flex flex-col gap-4">
              {column.orders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-ink-400 bg-ink-900 px-5 py-8 text-center text-xl font-bold text-white">
                  {column.empty}
                </div>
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
