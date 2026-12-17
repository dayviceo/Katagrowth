// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageTeam, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { countTenantRows, getTenantPlanLimits } from "@/lib/manager/limits";
import { formatBRL, formatDate, formatTime } from "@/lib/format";
import { TENANT_STATUS_LABELS } from "@/modules/tenancy/types";
import { subscriptionStatusLabel } from "@/lib/plans/subscription";
import { ORDER_STATUS_LABELS } from "@/modules/orders/types";
import { DASHBOARD_PERIODS, derivePendencies, nextStepLabel, parseDashboardPeriod, summarizeDay, summarizePeriod } from "@/modules/dashboard/dashboard";
import { getPendencyFacts, listDashboardFinanceEntries, listDashboardOrders } from "@/modules/dashboard/service";
import { MetricCard, SegmentedTabs, StatusChip } from "@/components/ui/design-system";
import { Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

const OPEN_ORDERS_SHOWN = 8;

function destinationLabel(order: {
  fulfillment: string;
  table_number: number | null;
  customer_name: string | null;
}): string {
  if (order.fulfillment === "table") {
    return order.table_number ? `Mesa ${order.table_number}` : "Mesa (presencial)";
  }
  if (order.fulfillment === "delivery") {
    return order.customer_name ? `Delivery · ${order.customer_name}` : "Delivery";
  }
  return order.customer_name ? `Retirada · ${order.customer_name}` : "Retirada no balcão";
}

/**
 * FOOD MANAGER - Dashboard do dia (Sprint 3, Parte A).
 * Primeira tela responde "como esta meu restaurante hoje": receita e
 * pedidos de hoje (fuso America/Sao_Paulo, receita só de concluidos),
 * abertos agora com próximo passo, mais vendidos e pendencias reais
 * com link direto. Cadastro e assinatura viram resumo discreto no
 * fim, sem card de promessa futura. Garçom/cozinha/entregador não chegam
 * aqui: o layout redireciona cada função para a sua tela
 * (canAccessManagerPath + roleHomePath), como antes.
 */
export default async function ManagerDashboardPage({
  searchParams,
}: {
  searchParams: { error?: string; period?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const tenant = manager.tenant;
  const now = new Date();
  const period = parseDashboardPeriod(searchParams.period);

  const [ordersRes, financeRes, facts, planInfo, countsRes, subscription] = await Promise.all([
    listDashboardOrders(client, tenant.id, now, period).catch(() => null),
    listDashboardFinanceEntries(client, tenant.id, period, now),
    getPendencyFacts(client, tenant.id),
    getTenantPlanLimits(client, tenant),
    Promise.allSettled([
      countTenantRows(client, "categories", tenant.id),
      countTenantRows(client, "products", tenant.id),
      countTenantRows(client, "product_images", tenant.id),
      countTenantRows(client, "addon_groups", tenant.id),
    ]).then((results) =>
      results.map((r) => (r.status === "fulfilled" ? r.value : null)),
    ),
    client
      .from("subscriptions")
      .select("id, plan_id, status, next_billing_at, created_at, plans(name, price_cents)")
      .eq("tenant_id", tenant.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .single()
      .then((r) => (r.error ? null : (r.data as Record<string, unknown> | null))),
  ]);

  const [categoryCount, productCount, imageCount, addonGroupCount] = countsRes;
  const day = ordersRes ? summarizeDay(ordersRes.orders, now) : null;
  const summary = ordersRes ? summarizePeriod(ordersRes.orders, financeRes.entries, period, now) : null;
  const maxBar = Math.max(1, ...(summary?.bars.map((b) => b.revenueCents) ?? [1]));
  const periodLabel = DASHBOARD_PERIODS.find((p) => p.value === period)?.label ?? "Hoje";
  const openCount = ordersRes?.openCount ?? null;
  // Convite pendente só quem gerencia equipe resolve (a tela Equipe
  // redireciona staff); para os demais, não vira link morto.
  const pendencies = derivePendencies(facts).filter(
    (p) => p.kind !== "pending-invites" || canManageTeam(manager.role),
  );
  const factsIncomplete =
    facts.acceptingOrders === null ||
    facts.pendingInvites === null ||
    facts.productsWithoutPhoto === null ||
    facts.unlinkedAddonGroups === null;
  const plan = subscription?.plans as { name?: string; price_cents?: number } | null;
  const showTeamShortcut = canManageTeam(manager.role);

  return (
    <div className={`${pageIdentityClass("command")} flex flex-col gap-5 sm:gap-6`}>
      <IdentityHeader
        identity="command"
        title="Visão geral"
        subtitle={`${tenant.name} · ${TENANT_STATUS_LABELS[tenant.status]}${day ? ` · ${formatDate(day.todayKey)}` : ""}`}
      >
        {openCount !== null && (
          <Link
            href="/manager/orders"
            className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 py-2 text-base font-extrabold ${
              openCount > 0 ? "kg-btn-primary" : "kg-btn-secondary"
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--kg-status-ready-dot)" }} aria-hidden="true" />
            {openCount > 0
              ? `${openCount} pedido(s) aberto(s) agora`
              : "Nenhum pedido aberto"}
          </Link>
        )}
      </IdentityHeader>

      {searchParams.error === "role" && (
        <div className="kg-alert-error" role="alert">
          Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura no catálogo e nas configurações. Peça ao dono do restaurante
          para subir seu cargo para gerente.
        </div>
      )}

      <SegmentedTabs
        ariaLabel="Período da visão geral"
        items={DASHBOARD_PERIODS.map((p) => ({
          href: p.value === "today" ? "/manager" : `/manager?period=${p.value}`,
          label: p.label,
          active: p.value === period,
        }))}
      />

      {!day && (
        <p className="kg-alert-warn" role="alert">
          Não foi possível carregar os pedidos de hoje agora. Os números abaixo ficam em branco em vez de
          mostrar zero inventado — atualize a página em instantes.
        </p>
      )}

      {/* Visao geral do periodo: só dado real, receita de concluidos. */}
      <section aria-label={`Resumo do período: ${periodLabel}`} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&_.kg-card]:h-full [&_.kg-card]:p-4 sm:[&_.kg-card]:p-5">
        <div className="kg-rise kg-rise-1 col-span-2 min-w-0 xl:col-span-1">
        <MetricCard highlight label={`Faturamento · ${periodLabel}`} value={summary ? formatBRL(summary.revenueCents) : "—"}
          note={summary ? (summary.completed > 0 ? `Só pedidos concluídos (${summary.completed})` : "Nenhum pedido concluído no período") : "Indisponível agora"} />
        </div>
        <div className="kg-rise kg-rise-2 min-w-0">
        <MetricCard label="Pedidos" value={summary ? summary.orders : "—"}
          note={summary ? `${summary.completed} concluído(s)${summary.cancelled > 0 ? ` · ${summary.cancelled} cancelado(s)` : ""}` : "Indisponível agora"} />
        </div>
        <div className="kg-rise kg-rise-2 min-w-0">
        <MetricCard label="Ticket médio" value={summary && summary.completed > 0 ? formatBRL(summary.ticketMedioCents) : "—"}
          note={summary && summary.completed > 0 ? "Faturamento ÷ concluídos" : "Aparece no primeiro concluído"} />
        </div>
        <div className="kg-rise kg-rise-3 col-span-2 min-w-0 xl:col-span-1">
        <MetricCard label="Abertos agora" value={openCount ?? "—"}
          note={openCount !== null && openCount > 0 ? "Pedindo ação na fila" : "Nada esperando ação"} />
        </div>
      </section>

      {summary && (
        <div className="kg-rise kg-rise-2 grid gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="kg-section-title">Faturamento no período</h2>
            <p className="kg-help mt-1">{period === "today" ? "Por bloco de 3 horas, só concluídos." : period === "year" ? "Por mês, só concluídos." : "Por dia, só concluídos."}</p>
            {summary.revenueCents === 0 ? (
              <p className="kg-empty mt-3">Sem faturamento concluído neste período ainda.</p>
            ) : (
              <>
                <div className="kg-bar-track mt-4" role="img" aria-label={`Gráfico de faturamento: total ${formatBRL(summary.revenueCents)}`}>
                  {summary.bars.map((bar, i) => (
                    <div key={`${bar.label}-${i}`} className={`kg-bar ${i === summary.bars.length - 1 ? "kg-bar-alt" : ""}`}
                      style={{ height: `${Math.max(3, Math.round((bar.revenueCents / maxBar) * 100))}%` }}
                      title={`${bar.label}: ${formatBRL(bar.revenueCents)}`} />
                  ))}
                </div>
                <div className="mt-1.5 flex gap-1.5 sm:gap-2" aria-hidden="true">
                  {summary.bars.map((bar, i) => (
                    <span key={`${bar.label}-${i}`} className="min-w-0 flex-1 truncate text-center text-xs font-semibold" style={{ color: "var(--kg-muted)" }}>{bar.label}</span>
                  ))}
                </div>
              </>
            )}
          </Card>

          <Card>
            <h2 className="kg-section-title">Vendas por canal</h2>
            <ul className="mt-2 flex flex-col">
              {summary.channels.map((channel) => (
                <li key={channel.fulfillment} className="flex items-center justify-between gap-3 py-2.5 text-base" style={{ borderBottom: "1px solid var(--kg-border)" }}>
                  <span className="min-w-0">
                    <strong className="block">{channel.label}</strong>
                    <span className="text-sm" style={{ color: "var(--kg-muted)" }}>{channel.orders} pedido(s) concluído(s)</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <strong className="block tabular-nums">{formatBRL(channel.revenueCents)}</strong>
                    <span className="text-sm tabular-nums" style={{ color: "var(--kg-muted)" }}>{channel.sharePercent}%</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="kg-help mt-3">
              Taxas de entrega cobradas: <strong>{formatBRL(summary.deliveryFeesCents)}</strong> em {summary.deliveryOrders} delivery(s) concluído(s).
            </p>
          </Card>

          <Card>
            <h2 className="kg-section-title">Custo e resultado</h2>
            {financeRes.failed ? (
              <p className="kg-help mt-1">Não foi possível carregar os lançamentos do Financeiro agora — custo e lucro ficam em branco, sem número inventado.</p>
            ) : summary.resultCents === null ? (
              <p className="kg-help mt-1">
                Nenhuma despesa lançada neste período, então não mostramos lucro: seria um número falso.
                Lance insumos, equipe e taxas no{" "}
                <Link href="/manager/finance" className="font-bold underline underline-offset-4" style={{ color: "var(--kg-on-primary-soft)" }}>Financeiro</Link>{" "}
                para ver o resultado real.
              </p>
            ) : (
              <ul className="mt-2 flex flex-col text-base">
                <li className="flex justify-between gap-3 py-2" style={{ borderBottom: "1px solid var(--kg-border)" }}><span>Faturamento</span><strong className="tabular-nums">{formatBRL(summary.revenueCents)}</strong></li>
                {summary.otherIncomeCents > 0 && <li className="flex justify-between gap-3 py-2" style={{ borderBottom: "1px solid var(--kg-border)" }}><span>Outras receitas lançadas</span><strong className="tabular-nums">{formatBRL(summary.otherIncomeCents)}</strong></li>}
                <li className="flex justify-between gap-3 py-2" style={{ borderBottom: "1px solid var(--kg-border)" }}><span>Despesas lançadas ({summary.expenseEntriesCount})</span><strong className="tabular-nums">− {formatBRL(summary.expensesCents)}</strong></li>
                <li className="flex justify-between gap-3 py-2"><span><strong>Resultado do período</strong></span><strong className="tabular-nums">{formatBRL(summary.resultCents)}</strong></li>
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="kg-section-title">Mais vendidos · {periodLabel}</h2>
            {summary.topProducts.length === 0 ? (
              <p className="kg-empty mt-3">Sem vendas concluídas no período ainda. O ranking aparece com o primeiro pedido concluído.</p>
            ) : (
              <ul className="mt-2 flex flex-col">
                {summary.topProducts.map((product, index) => (
                  <li key={product.name} className="flex items-center justify-between gap-3 py-2.5 text-base" style={{ borderBottom: "1px solid var(--kg-border)" }}>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="kg-counter">{index + 1}</span>
                      <span className="min-w-0 break-words font-medium">{product.name} <span style={{ color: "var(--kg-muted)" }}>({product.quantity}x)</span></span>
                    </span>
                    <strong className="shrink-0 tabular-nums">{formatBRL(product.revenueCents)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {day?.isEmptyDay && openCount === 0 && (
        <Card className="kg-rise kg-rise-2">
          <h2 className="kg-section-title">Nenhum pedido hoje ainda</h2>
          <p className="mt-1 text-base leading-relaxed ">
            Quando o primeiro pedido entrar pelo cardápio, ele aparece aqui e na fila de pedidos.
            Enquanto isso, confira o que ajuda a vender:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/manager/qr" className="kg-btn-primary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
              QR Codes e mesas
            </Link>
            <Link href="/manager/catalog" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
              Cardápio
            </Link>
            {showTeamShortcut ? (
              <Link href="/manager/team" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
                Equipe
              </Link>
            ) : (
              <Link href="/manager/orders" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
                Pedidos
              </Link>
            )}
          </div>
        </Card>
      )}

      {day && day.openOrders.length > 0 && (
        <Card className="kg-rise kg-rise-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="kg-section-title">Pedidos abertos agora</h2>
            <Link href="/manager/orders" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
              Abrir pedidos
            </Link>
          </div>
          {day.isEmptyDay && (
            <p className="mt-1 text-base leading-relaxed ">
              Nenhum pedido novo hoje ainda — mas há pedido aberto de antes pedindo ação:
            </p>
          )}
          <ul className="mt-2 flex flex-col">
            {day.openOrders.slice(0, OPEN_ORDERS_SHOWN).map((order) => (
              <li key={order.id} className="border-b  last:border-0">
                <Link
                  href="/manager/orders"
                  className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5"
                >
                  <span className="min-w-0 text-base ">
                    <strong>{order.short_code ?? "Pedido"}</strong> · {destinationLabel(order)} ·{" "}
                    {ORDER_STATUS_LABELS[order.status]} ·{" "}
                    <span className="tabular-nums ">
                      {formatDate(order.created_at) === formatDate(day.todayKey)
                        ? formatTime(order.created_at)
                        : `${formatDate(order.created_at)} ${formatTime(order.created_at)}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
                    <span className="font-semibold tabular-nums ">
                      {formatBRL(order.total_cents)}
                    </span>
                    <span className="rounded-full kg-status-ready px-3 py-1 text-sm font-bold">
                      {nextStepLabel(order)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {openCount !== null && openCount > OPEN_ORDERS_SHOWN && (
            <p className="mt-2 text-base ">
              E mais {openCount - OPEN_ORDERS_SHOWN} pedido(s) aberto(s) na{" "}
              <Link href="/manager/orders" className="font-bold underline underline-offset-4">
                fila de pedidos
              </Link>
              .
            </p>
          )}
        </Card>
      )}

      <Card className="kg-rise kg-rise-3">
          <h2 className="kg-section-title">Pendências</h2>
          {pendencies.length === 0 ? (
            <p className="mt-1 text-base leading-relaxed ">
              {factsIncomplete
                ? "Não foi possível conferir todas as pendências agora."
                : "Nenhuma pendência encontrada: cardápio aceitando pedidos, sem convite parado, foto ou adicional solto."}
            </p>
          ) : (
            <ul className="mt-2 flex flex-col">
              {pendencies.map((pendency) => (
                <li
                  key={pendency.kind}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b  py-3 last:border-0"
                >
                  <span className="min-w-0 flex-1 basis-56">
                    <strong className="block text-base ">{pendency.title}</strong>
                    <span className="mt-0.5 block text-sm leading-relaxed ">
                      {pendency.detail}
                    </span>
                  </span>
                  <Link
                    href={pendency.href}
                    className="kg-btn-secondary inline-flex min-h-11 shrink-0 items-center rounded-full px-4 py-2 text-base font-bold"
                  >
                    {pendency.actionLabel}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {pendencies.length > 0 && factsIncomplete && (
            <p className="mt-2 text-sm ">
              Algumas pendências não puderam ser conferidas agora.
            </p>
          )}
        </Card>

      {/* Cadastro e assinatura: resumo discreto, fora da primeira tela. */}
      <Card className="kg-rise kg-rise-3">
        <h2 className="kg-section-title">Cardápio e cadastro</h2>
        <p className="mt-1 text-base leading-relaxed ">
          {categoryCount ?? "—"} categoria(s) · {productCount ?? "—"} produto(s) ·{" "}
          {imageCount ?? "—"} imagem(ns) · {addonGroupCount ?? "—"} grupo(s) de adicionais
          <span className="">
            {" "}
            (limites do plano: {planInfo.limits.max_categories} categorias,{" "}
            {planInfo.limits.max_products} produtos, {planInfo.limits.max_images} imagens,{" "}
            {planInfo.limits.max_addon_groups} grupos)
          </span>
          .
        </p>
        {planInfo.source === "fallback-start" && (
          <p className="mt-2 text-sm leading-relaxed ">
            Este restaurante ainda não tem plano associado na plataforma; os limites acima são os
            propostos do Food Start até o operador confirmar o plano.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/manager/catalog" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
            Cardápio
          </Link>
          <Link href="/manager/addons" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
            Adicionais
          </Link>
          <Link href="/manager/identity" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
            Identidade visual
          </Link>
          <Link href="/manager/qr" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
            QR Codes e mesas
          </Link>
          <Link href="/manager/domains" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
            Domínios
          </Link>
        </div>
        <p className="mt-4 border-t  pt-3 text-sm leading-relaxed ">
          Assinatura:{" "}
          {subscription ? (
            <>
              <strong className="">{plan?.name ?? "—"}</strong>
              {typeof plan?.price_cents === "number" ? ` · ${formatBRL(plan.price_cents)}/mês` : ""} ·{" "}
              {subscriptionStatusLabel(String(subscription.status))} · próximo vencimento{" "}
              {formatDate(subscription.next_billing_at as string | null)}
            </>
          ) : (
            "nenhuma assinatura registrada para este restaurante"
          )}
          {" · "}
          <Link href="/manager/subscription" className="font-bold underline underline-offset-4">
            Ver assinatura
          </Link>
        </p>
      </Card>
    </div>
  );
}
