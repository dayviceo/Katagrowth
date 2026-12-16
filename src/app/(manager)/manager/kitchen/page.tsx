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
 * amber-400 (11.09:1).
 *
 * Correcao UX cozinha mobile (screenshots 2026-12-16 18:04): titulo,
 * descricao e colunas apareciam brancos sobre fundo claro no celular.
 * Causa real: as classes do fundo escuro eram montadas por template
 * em page-identity.tsx e o Tailwind podava `.kg-id-tv`/`.kg-page-tv`
 * do CSS gerado, mantendo so o texto branco das regras filhas.
 * Correcao na causa: literais completos em page-identity.tsx +
 * especificidade dupla em globals.css; painel escuro inteiro no
 * celular e na TV, fundo e texto sempre coerentes. Contrastes
 * medidos (AA, maioria AAA): titulo/descricao/colunas branco sobre
 * ink-950 18.52:1, rotulo brand-200 12.00:1, contadores ink-950
 * sobre branco 18.52:1, resumo ink-950 sobre amber-400 11.09:1,
 * vazio branco sobre ink-900 16.53:1, som branco 16.53:1 / aviso
 * amber-300 11.46:1 / ligado brand-300 7.51:1 sobre ink-900.
 * Estado vazio compacto no celular (sem cartao escuro gigante);
 * leitura de longe preservada no lg (TV/desktop).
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
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className={`max-w-full break-words rounded-full px-4 py-1.5 text-center text-lg font-extrabold tracking-wide lg:px-5 lg:py-2 lg:text-xl ${type.className}`}>{type.text}</span>
        <span
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-base font-extrabold tabular-nums lg:text-lg ${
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
      <p className="mt-2.5 break-words text-base font-bold text-ink-100 lg:text-lg">
        {order.short_code ?? ""} · {ORDER_STATUS_LABELS[order.status]}
      </p>
      <ul className="mt-3 flex min-w-0 flex-col gap-2.5 text-xl leading-snug text-white lg:text-2xl">
        {order.items.map((item) => (
          <li key={item.id} className="min-w-0 break-words">
            <span className="break-words font-bold">
              {item.quantity}x {item.product_name ?? "Item"}
            </span>
            {item.addons.map((a) => (
              <span key={a.id} className="block break-words pl-6 text-lg font-semibold text-ink-100 lg:pl-7 lg:text-xl">
                + {a.addon_name ?? "Adicional"}
              </span>
            ))}
            {item.note && <span className="block break-words pl-6 text-lg font-bold italic text-amber-300 lg:pl-7 lg:text-xl">Obs.: {item.note}</span>}
          </li>
        ))}
      </ul>
      {order.notes && <p className="mt-2.5 break-words text-lg font-bold italic text-amber-300 lg:text-xl">Obs. do pedido: {order.notes}</p>}
      <p className="mt-2.5 break-words text-base font-medium text-ink-100 lg:text-lg">
        {order.customer_name ? `${order.customer_name} · ` : ""}
        {formatDateTime(order.created_at)}
      </p>
      {order.status === "ready" && order.fulfillment !== "pickup" && (
        <p className="mt-3 break-words rounded-xl bg-ink-800 px-3.5 py-3 text-lg font-bold text-white lg:text-xl">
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
        <p className="mt-3 break-words rounded-xl bg-ink-800 px-3.5 py-3 text-lg font-bold text-white lg:text-xl">
          Cliente avisado: pronto para retirar no balcão.
        </p>
      )}
      <p className="mt-3 break-words rounded-xl bg-amber-400 px-3.5 py-3 text-lg font-extrabold text-ink-950 lg:text-xl">
        {nextStepLabel(order, assigneeName)}
      </p>
      {intent && (
        <form action={advanceKitchenAction} className="mt-4">
          <input type="hidden" name="order_id" value={order.id} />
          <input type="hidden" name="intent" value={intent.value} />
          <Button type="submit" pendingLabel="Atualizando…" className="min-h-14 w-full whitespace-normal break-words px-4 py-4 text-xl lg:min-h-16 lg:text-2xl">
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
    <div className={`${pageIdentityClass("tv")} flex min-w-0 flex-col gap-4`}>
      <IdentityHeader
        identity="tv"
        title="Cozinha"
        subtitle={
          (kitchenFlow === "auto" ? "Aceitar já começa o preparo." : "Aceitar → preparando → pronto.") +
          (settings?.autoAssign === false ? " Atribuição automática desligada." : "")
        }
      >
        <p
          className="max-w-full break-words rounded-full bg-amber-400 px-4 py-2.5 text-center text-base font-extrabold tabular-nums text-ink-950 lg:text-lg"
          role="status"
        >
          {columns[0].orders.length} {columns[0].orders.length === 1 ? "novo" : "novos"} ·{" "}
          {columns[1].orders.length} preparando · {columns[2].orders.length}{" "}
          {columns[2].orders.length === 1 ? "pronto" : "prontos"}
        </p>
      </IdentityHeader>

      {/* Som discreto, no mesmo painel escuro (sem faixa branca nem
          texto marrom): branco/amber-300 sobre ink-900, AA medido. */}
      <div className="w-full min-w-0 self-start rounded-xl border border-ink-600 bg-ink-900 px-3 sm:w-auto">
        <OperationAutoRefresh
          tenantId={manager.tenantId}
          watchIds={orders.filter((o) => o.status === "received").map((o) => o.id)}
          label="Pedido novo na cozinha!"
          intervalMs={8000}
          initialSignature={openOrdersSignature(orders, Date.now())}
          tone="dark"
        />
      </div>

      {searchParams.saved === "1" && <div className="kg-alert-ok text-base" role="status">Pedido atualizado.</div>}
      {searchParams.error && (
        <div className="kg-alert-error text-base" role="alert">
          {searchParams.error === "transition"
            ? "Esse pedido mudou de estado. O painel já foi atualizado."
            : "Não foi possível atualizar. Se for ao marcar pronto, confira se a migration 0020 foi aplicada."}
        </div>
      )}
      {loadError && <div className="kg-alert-warn text-base" role="alert">{loadError}</div>}

      <div className="grid min-w-0 gap-5 lg:grid-cols-3 lg:gap-5">
        {columns.map((column) => (
          <section key={column.title} aria-label={column.title} className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-3 text-2xl font-extrabold tracking-tight text-white lg:text-3xl">
              <span className={`h-4 w-4 shrink-0 rounded-full ${column.dot}`} aria-hidden="true" />
              {column.title}
              <span className="rounded-full bg-white px-3 py-0.5 text-lg font-extrabold tabular-nums text-ink-950">
                {column.orders.length}
              </span>
            </h2>
            <div className="mt-3 flex flex-col gap-4">
              {column.orders.length === 0 ? (
                <div className="break-words rounded-2xl border border-dashed border-ink-400 bg-ink-900 px-4 py-3.5 text-center text-base font-bold leading-snug text-white lg:px-5 lg:py-8 lg:text-xl">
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
