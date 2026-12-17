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
import { IdentityHeader } from "@/components/ui/page-identity";
import {
  listProducts,
  listTenantAssemblySteps,
  listTenantProductImages,
} from "@/modules/catalog/service";
import { publicImageUrl } from "@/lib/manager/storage";
import {
  buildKitchenVisuals,
  EMPTY_KITCHEN_VISUAL,
  type KitchenProductVisual,
} from "@/modules/orders/kitchen-visual";
import { KitchenItemVisual } from "@/modules/orders/components/KitchenItemVisual";

/**
 * EQUIPE E OPERACAO - painel da cozinha (TV/notebook/celular).
 * Cards grandes legiveis de longe, colunas Novos -> Preparando ->
 * Prontos, tipo em destaque. Botoes conforme o fluxo do dono
 * (manual/automático). Ao marcar pronto, garçom/entregador disponível
 * e atribuído automaticamente; retirada avisa o cliente no balcão.
 *
 * Sprint 2 Confianca P1 (Parte B): leitura de longe e tamanho +
 * contraste medido (WCAG), não só cor. Titulo de coluna 30px branco
 * sobre ink-950 (18.52:1), descrição 18px branca (18.52:1), itens
 * 24px brancos sobre ink-900 (16.53:1), próximo passo ink-950 sobre
 * amber-400 (11.09:1).
 *
 * Correcao UX cozinha mobile (screenshots 2026-12-16 18:04): titulo,
 * descrição e colunas apareciam brancos sobre fundo claro no celular.
 * Causa real: as classes do fundo escuro eram montadas por template
 * em page-identity.tsx e o Tailwind podava `.kg-id-tv`/`.kg-page-tv`
 * do CSS gerado, mantendo só o texto branco das regras filhas.
 * Correcao na causa: literais completos em page-identity.tsx +
 * especificidade dupla em globals.css; painel escuro inteiro no
 * celular e na TV, fundo e texto sempre coerentes. Contrastes
 * medidos (AA, maioria AAA): titulo/descrição/colunas branco sobre
 * ink-950 18.52:1, rotulo claro 12.00:1, contadores ink-950
 * sobre branco 18.52:1, resumo ink-950 sobre amber-400 11.09:1,
 * vazio branco sobre ink-900 16.53:1, som branco 16.53:1 / aviso
 * amber-300 11.46:1 / ligado verde-claro 7.51:1 sobre ink-900.
 * Rebrand fase 1 (2026-12-16): cozinha segue o tema claro/escuro
 * com tokens semanticos — fim do painel preto e do banner amarelo
 * saturado; vazio leve tracejado, contadores compactos.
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
      className: "kg-active",
    };
  }
  if (order.fulfillment === "delivery")
    return { text: "DELIVERY", className: "bg-[var(--kg-status-info-bg)] text-[var(--kg-status-info-fg)]" };
  return { text: "RETIRADA", className: "kg-status-new" };
}

function KitchenCard({
  order,
  assigneeName,
  kitchenFlow,
  visuals,
}: {
  order: OrderWithItems;
  assigneeName: string | null;
  kitchenFlow: "manual" | "auto";
  visuals: Map<string, KitchenProductVisual>;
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
  const accent =
    order.status === "received" || order.status === "accepted"
      ? "border-l-[var(--kg-status-new-dot)]"
      : order.status === "preparing"
        ? "border-l-[var(--kg-status-prep-dot)]"
        : "border-l-[var(--kg-status-ready-dot)]";
  return (
    <Card
      className={`border-l-4 ${accent} ${
        order.status === "received"
          ? `ring-2 ring-[var(--kg-status-new-dot)] ${waiting <= 2 ? "kg-pop" : ""}`
          : order.status === "ready"
            ? "ring-1 ring-[var(--kg-status-ready-dot)]"
            : ""
      }`}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className={`max-w-full break-words rounded-full px-4 py-1.5 text-center text-lg font-extrabold tracking-wide lg:px-5 lg:py-2 lg:text-xl ${type.className}`}>{type.text}</span>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-base font-extrabold tabular-nums lg:px-4 lg:py-2 lg:text-xl ${
            waiting >= 20
              ? "kg-status-late border-[var(--kg-status-late-dot)]"
              : waiting >= 10
                ? "kg-status-new border-[var(--kg-status-new-dot)]"
                : "kg-status-ready border-[var(--kg-status-ready-dot)]"
          }`}
          aria-label={`Tempo de espera: ${elapsedLabel(order.created_at)}`}
        >
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
          {elapsedLabel(order.created_at)}
        </span>
      </div>
      <p className="mt-2.5 break-words text-base font-bold lg:text-lg" style={{ color: "var(--kg-muted)" }}>
        {order.short_code ?? ""} · {ORDER_STATUS_LABELS[order.status]}
      </p>
      <ul className="mt-3 flex min-w-0 flex-col divide-y divide-[var(--kg-border)] text-xl leading-snug lg:text-2xl">
        {order.items.map((item) => (
          <li key={item.id} className="flex min-w-0 gap-3 py-3 first:pt-0 last:pb-0">
            {/* Foto real do prato (Etapa 3): toque abre a ficha de
                montagem com adicionais deste pedido em destaque. */}
            <KitchenItemVisual
              productName={item.product_name ?? "Item"}
              quantity={item.quantity}
              addons={item.addons.map((a) => a.addon_name ?? "Adicional")}
              itemNote={item.note}
              orderNote={order.notes}
              visual={
                (item.product_id ? visuals.get(item.product_id) : undefined) ??
                EMPTY_KITCHEN_VISUAL
              }
            />
            <span className="min-w-0 flex-1">
              <span className="break-words font-bold">
                <span className="kg-active mr-1.5 inline-flex min-w-9 items-center justify-center rounded-lg px-1.5 py-0.5 align-middle text-lg font-extrabold tabular-nums lg:text-xl">
                  {item.quantity}x
                </span>
                {item.product_name ?? "Item"}
              </span>
              {item.addons.length > 0 && (
                <span className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Adicionais escolhidos">
                  {item.addons.map((a) => (
                    <span
                      key={a.id}
                      className="kg-status-new max-w-full break-words rounded-full px-3 py-1 text-base font-extrabold leading-snug lg:text-lg"
                    >
                      + {a.addon_name ?? "Adicional"}
                    </span>
                  ))}
                </span>
              )}
              {item.note && <span className="kg-status-new mt-1.5 block break-words rounded-lg py-1 pl-3 pr-2 text-lg font-bold italic lg:text-xl">Obs.: {item.note}</span>}
            </span>
          </li>
        ))}
      </ul>
      {order.notes && <p className="kg-status-new mt-2.5 break-words rounded-lg px-3 py-2 text-lg font-bold italic lg:text-xl">Obs. do pedido: {order.notes}</p>}
      <p className="mt-2.5 break-words text-base font-medium lg:text-lg" style={{ color: "var(--kg-muted)" }}>
        {order.customer_name ? `${order.customer_name} · ` : ""}
        {formatDateTime(order.created_at)}
      </p>
      {order.status === "ready" && order.fulfillment !== "pickup" && (
        <p className="kg-kitchen-assignee">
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
        <p className="kg-kitchen-assignee">
          Cliente avisado: pronto para retirar no balcão.
        </p>
      )}
      <p className="kg-kitchen-next">
        {nextStepLabel(order, assigneeName)}
      </p>
      {intent && (
        <form action={advanceKitchenAction} className="mt-4">
          <input type="hidden" name="order_id" value={order.id} />
          <input type="hidden" name="intent" value={intent.value} />
          <Button type="submit" pendingLabel="Atualizando…" className="min-h-14 w-full whitespace-normal break-words px-4 py-4 text-xl shadow-[var(--kg-shadow)] lg:min-h-[4.5rem] lg:text-2xl">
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
    loadError = "Não foi possível carregar os pedidos agora. Recarregue a página em alguns instantes.";
  }
  // Referências visuais (Etapa 3): foto/montagem são apoio — se a
  // leitura falhar, a cozinha opera igual, só sem miniatura/ficha.
  const [products, images, assemblySteps] = await Promise.all([
    listProducts(client, manager.tenantId).catch(() => []),
    listTenantProductImages(client, manager.tenantId).catch(() => []),
    listTenantAssemblySteps(client, manager.tenantId).catch(() => []),
  ]);
  const visuals = buildKitchenVisuals(products, images, assemblySteps, publicImageUrl);
  const settings = await getOperationSettings(client, manager.tenantId).catch(() => null);
  const kitchenFlow = settings?.kitchenFlow ?? "manual";
  const members = await listTeamMembers(client, manager.tenantId).catch(() => []);
  const memberName = new Map(members.map((m) => [m.id, m.display_name ?? m.invited_email ?? "Equipe"]));

  const columns: { title: string; dot: string; orders: OrderWithItems[]; empty: string }[] = [
    {
      title: "Novos",
      dot: "var(--kg-status-new-dot)",
      orders: orders.filter((o) => o.status === "received" || o.status === "accepted"),
      empty: "Nenhum pedido novo.",
    },
    {
      title: "Preparando",
      dot: "var(--kg-status-prep-dot)",
      orders: orders.filter((o) => o.status === "preparing"),
      empty: "Nada no preparo.",
    },
    {
      title: "Prontos",
      dot: "var(--kg-status-ready-dot)",
      orders: orders.filter((o) => o.status === "ready"),
      empty: "Nenhum pedido pronto aguardando retirada.",
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <IdentityHeader
        identity="tv"
        title="Cozinha"
        subtitle={
          (kitchenFlow === "auto" ? "Aceitar já começa o preparo." : "Aceitar → preparando → pronto.") +
          (settings?.autoAssign === false ? " Atribuição automática desligada." : "")
        }
      >
        <p
          className="max-w-full break-words rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-4 py-2.5 text-center text-base font-extrabold tabular-nums text-[var(--kg-text)] lg:text-lg"
          role="status"
        >
          {columns[0].orders.length} {columns[0].orders.length === 1 ? "novo" : "novos"} ·{" "}
          {columns[1].orders.length} preparando · {columns[2].orders.length}{" "}
          {columns[2].orders.length === 1 ? "pronto" : "prontos"}
        </p>
      </IdentityHeader>

      {/* Som discreto, no mesmo painel escuro (sem faixa branca nem
          texto marrom): branco/amber-300 sobre ink-900, AA medido. */}
      <div className="kg-card w-full min-w-0 self-start px-3 py-1 sm:w-auto">
        <OperationAutoRefresh
          tenantId={manager.tenantId}
          watchIds={orders.filter((o) => o.status === "received").map((o) => o.id)}
          label="Pedido novo na cozinha!"
          intervalMs={8000}
          initialSignature={openOrdersSignature(orders, Date.now())}
        />
      </div>

      {searchParams.saved === "1" && <div className="kg-alert-ok text-base" role="status">Pedido atualizado.</div>}
      {searchParams.error && (
        <div className="kg-alert-error text-base" role="alert">
          {searchParams.error === "transition"
            ? "Esse pedido mudou de estado. O painel já foi atualizado."
            : "Não foi possível atualizar agora. Tente de novo em alguns instantes."}
        </div>
      )}
      {loadError && <div className="kg-alert-warn text-base" role="alert">{loadError}</div>}

      {/* Colunas sem espremer (auditoria comercial 2026-12-16):
          3 colunas em 768px davam ~230px cada (ilegível de longe);
          tablet fica em 2 colunas largas (~358px) e as 3 colunas
          só entram no xl, quando cada uma passa de ~315px — na TV
          (1920, teto 1280 do Manager) chegam a ~400px. */}
      <div className="grid min-w-0 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {columns.map((column, columnIndex) => (
          <section
            key={column.title}
            aria-label={column.title}
            className={`kg-rise min-w-0 ${columnIndex === 1 ? "kg-rise-1" : columnIndex === 2 ? "kg-rise-2" : ""}`}
          >
            <h2 className="kg-kitchen-col-title">
              <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: column.dot }} aria-hidden="true" />
              {column.title}
              <span className="kg-counter">
                {column.orders.length}
              </span>
              <span className="h-px min-w-6 flex-1 bg-[var(--kg-border)]" aria-hidden="true" />
            </h2>
            <div className="mt-3 flex flex-col gap-4">
              {column.orders.length === 0 ? (
                <div className="kg-kitchen-empty">
                  {column.empty}
                </div>
              ) : (
                column.orders.map((order) => (
                  <KitchenCard
                    key={order.id}
                    order={order}
                    kitchenFlow={kitchenFlow}
                    visuals={visuals}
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
