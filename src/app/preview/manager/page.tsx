export const runtime = "edge";
/** Sprint 1 preview real: Hoje (proxima acao) + Pedidos do piloto
 * sobre pedidos reais do tenant logado. Avancar usa a MESMA server
 * action de /manager/orders (permissao por papel no servidor). */
import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/format";
import { listDashboardOrders } from "@/modules/dashboard/service";
import { summarizeDay } from "@/modules/dashboard/dashboard";
import { ORDER_STATUS_LABELS } from "@/modules/orders/types";
import { operateOrderAction } from "@/app/(manager)/manager/orders/actions";
import { filterOrders, nextActionQueue, ORDER_FILTERS, type OrderFilter } from "@/modules/preview/pilot";

export default async function PreviewManagerPage({ searchParams }: {
  searchParams: { filtro?: string; saved?: string; error?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const now = new Date();
  const res = await listDashboardOrders(client, manager.tenant.id, now, "today").catch(() => null);
  const orders = res?.orders ?? [];
  const day = summarizeDay(orders, now);
  const queue = nextActionQueue(orders, now);
  const filter = (ORDER_FILTERS.some((f) => f.key === searchParams.filtro)
    ? searchParams.filtro : "todos") as OrderFilter;
  const listed = filterOrders(orders, filter);

  return <main className="pv-wrap">
    <header className="pv-store"><div>
      <h1>Hoje · {manager.tenant.name}</h1>
      <p className="pv-open">{queue.length} pedido(s) pedindo ação</p></div>
      <span className="pv-seal">Preview Sprint 1</span></header>

    {searchParams.saved && <p className="pv-note" role="status">Feito. Pedido atualizado de verdade.</p>}
    {searchParams.error && <p className="pv-error" role="alert">
      Não deu pra fazer essa ação ({searchParams.error}). Confira seu papel e o estado do pedido.</p>}
    {!res && <p className="pv-error" role="alert">Não foi possível carregar os pedidos agora.</p>}

    <section className="pv-metrics" style={{ maxWidth: 1100, margin: "14px auto" }}>
      <div className="pv-metric"><span>Pedidos hoje</span><b>{day.ordersToday}</b></div>
      <div className="pv-metric"><span>Concluídos hoje</span><b>{day.completedToday}</b></div>
      <div className="pv-metric"><span>Receita de hoje (concluídos)</span><b>{formatBRL(day.revenueCents)}</b></div>
      <div className="pv-metric"><span>Abertos agora</span><b>{queue.length}</b></div>
    </section>

    <section style={{ maxWidth: 1100, margin: "0 auto" }}>
      <h2>Precisa de você</h2>
      {queue.length === 0
        ? <p className="pv-note">Nada esperando ação agora. Quando um pedido real entrar, ele aparece aqui.</p>
        : <div className="pv-queue">{queue.map(({ order, action, actionLabel, waitMinutes, late }) => (
          <article key={order.id} className={late ? "pv-card late" : "pv-card"}>
            <strong>#{order.short_code ?? order.id.slice(0, 6)}</strong>{" "}
            {ORDER_STATUS_LABELS[order.status]} ·{" "}
            {order.fulfillment === "table" ? `Mesa ${order.table_number ?? ""}`
              : order.fulfillment === "delivery" ? "Delivery" : "Retirada"}
            {order.customer_name ? ` · ${order.customer_name}` : ""} · {formatBRL(order.total_cents)}{" "}
            <span className={late ? "pv-wait" : undefined}>esperando {waitMinutes} min</span>
            <p>{order.items.map((i) => `${i.quantity}× ${i.product_name ?? "Item"}`).join(", ")}</p>
            {action && <form action={operateOrderAction}>
              <input type="hidden" name="order_id" value={order.id} />
              <input type="hidden" name="action" value={action} />
              <input type="hidden" name="back_to" value="/preview/manager" />
              <button type="submit" className="pv-cta" style={{ width: "100%" }}>{actionLabel}</button>
            </form>}
          </article>))}</div>}

      <h2>Pedidos</h2>
      <nav className="pv-filters" aria-label="Filtrar pedidos">
        {ORDER_FILTERS.map((f) => <Link key={f.key}
          href={`/preview/manager?filtro=${f.key}`}
          className={filter === f.key ? "on" : undefined}>
          {f.label} · {filterOrders(orders, f.key).length}</Link>)}
      </nav>
      <div className="pv-queue" style={{ marginTop: 12 }}>
        {listed.length === 0 ? <p className="pv-note">Nenhum pedido neste filtro.</p>
          : listed.map((o) => <article key={o.id} className="pv-card">
              <strong>#{o.short_code ?? o.id.slice(0, 6)}</strong> {ORDER_STATUS_LABELS[o.status]} ·{" "}
              {o.customer_name ?? "Cliente"} · {formatBRL(o.total_cents)}
              <p>{o.items.map((i) => `${i.quantity}× ${i.product_name ?? "Item"}`).join(", ")}</p>
            </article>)}
      </div>
      <p><Link href="/manager">Voltar ao painel oficial</Link> ·{" "}
        <Link href={`/preview/menu/${manager.tenant.slug}`}>Abrir cardápio preview da loja</Link></p>
    </section>
  </main>;
}
