export const runtime = "edge";
/** Dono identico ao piloto aprovado, sobre backend real.
 * Navegacao Hoje·Pedidos·Dinheiro·Mais; Mais abre Clientes, Cardapio,
 * QR, Equipe, Configuracoes, Avisos e Conta. Nada simulado fingido:
 * selo so onde a integracao ainda nao existe (declarado na tela). */
import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/format";
import { listDashboardOrders } from "@/modules/dashboard/service";
import { summarizeDay } from "@/modules/dashboard/dashboard";
import { ORDER_STATUS_LABELS } from "@/modules/orders/types";
import { operateOrderAction } from "@/app/(manager)/manager/orders/actions";
import { listMyNotifications, countUnreadNotifications } from "@/modules/notifications/service";
import { filterOrders, nextActionQueue, ORDER_FILTERS, type OrderFilter } from "@/modules/preview/pilot";
import ThemeToggle from "@/modules/preview/ThemeToggle";
import { Dinheiro } from "@/modules/preview/owner/Dinheiro";
import { Clientes, CardapioAdmin, QrCodes } from "@/modules/preview/owner/Gestao";
import { Equipe, Configuracoes, Conta } from "@/modules/preview/owner/EquipeConfig";

type SP = Record<string, string | undefined>;
const MAIS = [
  ["clientes", "Clientes e cupons", "CRM, sumidos e cupons reais"],
  ["pratos", "Cardápio", "pratos, categorias, pausar e margem"],
  ["qr", "QR Codes", "cardápio, mesas e balcão"],
  ["equipe", "Equipe", "papéis, convites e acessos"],
  ["config", "Configurações", "loja, horários, zonas e pagamentos"],
  ["avisos", "Avisos", "histórico do sino"],
  ["conta", "Conta", "plano, sessão e sair"],
] as const;

export default async function PreviewManagerPage({ searchParams }: { searchParams: SP }) {
  const manager = await requireManager();
  const client = createSessionClient();
  const tela = searchParams.tela ?? "hoje";
  const now = new Date();
  const [res, unread] = await Promise.all([
    listDashboardOrders(client, manager.tenant.id, now, "today").catch(() => null),
    countUnreadNotifications(client).catch(() => 0),
  ]);
  const orders = res?.orders ?? [];
  const day = summarizeDay(orders, now);
  const queue = nextActionQueue(orders, now);
  const filter = (ORDER_FILTERS.some((f) => f.key === searchParams.filtro)
    ? searchParams.filtro : "todos") as OrderFilter;
  const listed = filterOrders(orders, filter);
  const detail = searchParams.pedido
    ? orders.find((o) => o.id === searchParams.pedido) : undefined;
  const nav = [["hoje", "Hoje"], ["pedidos", "Pedidos"], ["dinheiro", "Dinheiro"], ["mais", "Mais"]] as const;
  const navOn = (k: string) => tela === k || (k === "mais" && MAIS.some(([m]) => m === tela));

  const orderCard = (o: (typeof orders)[number], action?: (typeof queue)[number]) => (
    <article key={o.id} className={action?.late ? "pv-card late" : "pv-card"}>
      <Link href={`/preview/manager?tela=pedidos&pedido=${o.id}`} style={{ color: "inherit", textDecoration: "none" }}>
        <strong>#{o.short_code ?? o.id.slice(0, 6)}</strong> {ORDER_STATUS_LABELS[o.status]} ·{" "}
        {o.fulfillment === "table" ? `Mesa ${o.table_number ?? ""}` : o.fulfillment === "delivery" ? "Delivery" : "Retirada"}
        {o.customer_name ? ` · ${o.customer_name}` : ""} · {formatBRL(o.total_cents)}
        {action && <span className={action.late ? "pv-wait" : undefined}> · esperando {action.waitMinutes} min</span>}
        <p>{o.items.map((i) => `${i.quantity}× ${i.product_name ?? "Item"}`).join(", ")}</p>
      </Link>
      {action?.action && <form action={operateOrderAction}>
        <input type="hidden" name="order_id" value={o.id} />
        <input type="hidden" name="action" value={action.action} />
        <input type="hidden" name="back_to" value={`/preview/manager?tela=${tela}`} />
        <button type="submit" className="pv-cta" style={{ width: "100%" }}>{action.actionLabel}</button>
      </form>}
    </article>);

  return <main className="pv-wrap">
    <header className="pv-top">
      <div className="pv-brand">KataGrowth<small>{manager.tenant.name} · Dono</small></div>
      <span className="pv-seal">Preview</span>
      <ThemeToggle />
      <Link className="pv-bell" href="/preview/manager?tela=avisos" aria-label="Avisos">
        🔔{unread > 0 && <span className="pv-badge">{unread}</span>}</Link>
    </header>

    <div className="pv-main">
      {searchParams.saved && <p className="pv-note" role="status">Feito. Salvo de verdade.</p>}
      {searchParams.error && <p className="pv-error" role="alert">Não deu pra fazer ({searchParams.error}). Confira os campos e seu papel.</p>}
      {!res && (tela === "hoje" || tela === "pedidos") &&
        <p className="pv-error" role="alert">Não foi possível carregar os pedidos agora.</p>}

      {tela === "hoje" && <>
        <h2>Hoje</h2>
        <section className="pv-metrics">
          <div className="pv-metric"><span>Pedidos hoje</span><b>{day.ordersToday}</b></div>
          <div className="pv-metric"><span>Concluídos</span><b>{day.completedToday}</b></div>
          <div className="pv-metric"><span>Receita de hoje (concluídos)</span><b>{formatBRL(day.revenueCents)}</b></div>
          <div className="pv-metric"><span>Precisa de você</span><b>{queue.length}</b></div>
        </section>
        <h2>Precisa de você</h2>
        {queue.length === 0
          ? <p className="pv-note">Nada esperando ação agora. Pedido real novo aparece aqui e toca o sino.</p>
          : <div className="pv-queue">{queue.map((q) => orderCard(q.order, q))}</div>}
      </>}

      {tela === "pedidos" && <div className="pv-cols"><section>
        <h2>Pedidos</h2>
        <nav className="pv-filters" aria-label="Filtrar pedidos">
          {ORDER_FILTERS.map((f) => <Link key={f.key}
            href={`/preview/manager?tela=pedidos&filtro=${f.key}`}
            className={filter === f.key ? "on" : undefined}>
            {f.label} · {filterOrders(orders, f.key).length}</Link>)}
        </nav>
        <div className="pv-queue" style={{ marginTop: 12 }}>
          {listed.length === 0 ? <p className="pv-note">Nenhum pedido neste filtro.</p>
            : listed.map((o) => orderCard(o, queue.find((q) => q.order.id === o.id)))}
        </div>
      </section>
      {detail && <aside className="pv-detail" aria-label="Detalhe do pedido">
        <h2>#{detail.short_code ?? detail.id.slice(0, 6)} · {ORDER_STATUS_LABELS[detail.status]}</h2>
        <p>{detail.customer_name ?? "Cliente"}</p>
        {detail.items.map((i, ix) => <div key={ix} className="pv-line">
          <span>{i.quantity}× {i.product_name ?? "Item"}</span><b>{formatBRL(i.quantity * i.unit_price_cents)}</b></div>)}
        <div className="pv-line pv-total"><span>Total</span><b>{formatBRL(detail.total_cents)}</b></div>
        <p className="pv-sub">{detail.fulfillment === "table" ? `Mesa ${detail.table_number ?? ""}`
          : detail.fulfillment === "delivery" ? "Delivery" : "Retirada no balcão"}</p>
        <Link className="pv-btn2" href="/preview/manager?tela=pedidos">Fechar detalhe</Link>
      </aside>}
      </div>}

      {tela === "dinheiro" && <Dinheiro client={client} tenantId={manager.tenant.id} searchParams={searchParams} />}
      {tela === "clientes" && <Clientes client={client} tenantId={manager.tenant.id} searchParams={searchParams} />}
      {tela === "pratos" && <CardapioAdmin client={client} tenantId={manager.tenant.id} searchParams={searchParams} />}
      {tela === "qr" && <QrCodes client={client} tenantId={manager.tenant.id} searchParams={searchParams} tenantSlug={manager.tenant.slug} />}
      {tela === "equipe" && <Equipe client={client} tenantId={manager.tenant.id} searchParams={searchParams} />}
      {tela === "config" && <Configuracoes client={client} tenantId={manager.tenant.id} searchParams={searchParams} tenant={manager.tenant} />}
      {tela === "conta" && <Conta manager={manager} />}

      {tela === "avisos" && <Avisos client={client} />}

      {tela === "mais" && <>
        <h2>Mais</h2>
        <nav className="pv-mais">
          {MAIS.map(([k, label, sub]) => <Link key={k} href={`/preview/manager?tela=${k}`}>
            <span>{label}<br /><small>{sub}</small></span><span aria-hidden>›</span></Link>)}
          <Link href={`/preview/menu/${manager.tenant.slug}`}>
            <span>Ver como cliente<br /><small>cardápio público da loja</small></span><span aria-hidden>›</span></Link>
        </nav>
      </>}
    </div>

    <nav className="pv-bottomnav" aria-label="Navegação do dono">
      {nav.map(([k, label]) => <Link key={k}
        href={k === "hoje" ? "/preview/manager" : `/preview/manager?tela=${k}`}
        className={navOn(k) ? "on" : undefined}>{label}
        {k === "hoje" && queue.length > 0 && <span className="pv-badge">{queue.length}</span>}</Link>)}
    </nav>
  </main>;
}

async function Avisos({ client }: { client: ReturnType<typeof createSessionClient> }) {
  const notes = await listMyNotifications(client).catch(() => []);
  return <><h2>Avisos</h2>
    {notes.length === 0 ? <p className="pv-note">Nenhum aviso ainda. Pedido novo e chamado aparecem aqui e no sino.</p>
      : <div className="pv-queue">{notes.map((n) => <article key={n.id} className="pv-card">
          <strong>{n.title}</strong>{!n.read_at && <span className="pv-badge"> novo</span>}
          {n.body && <p>{n.body}</p>}
          <small className="pv-sub">{new Date(n.created_at).toLocaleString("pt-BR")}</small>
        </article>)}</div>}</>;
}
