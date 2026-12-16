// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageTeam } from "@/lib/auth/roles";
import { countTenantRows, getTenantPlanLimits } from "@/lib/manager/limits";
import { formatBRL, formatDate, formatTime } from "@/lib/format";
import { TENANT_STATUS_LABELS } from "@/modules/tenancy/types";
import { ORDER_STATUS_LABELS } from "@/modules/orders/types";
import { derivePendencies, nextStepLabel, summarizeDay } from "@/modules/dashboard/dashboard";
import { getPendencyFacts, listDashboardOrders } from "@/modules/dashboard/service";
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
 * pedidos de hoje (fuso America/Sao_Paulo, receita so de concluidos),
 * abertos agora com proximo passo, mais vendidos e pendencias reais
 * com link direto. Cadastro e assinatura viram resumo discreto no
 * fim, sem card de promessa futura. Garcom/cozinha/entregador nao chegam
 * aqui: o layout redireciona cada funcao para a sua tela
 * (canAccessManagerPath + roleHomePath), como antes.
 */
export default async function ManagerDashboardPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const tenant = manager.tenant;
  const now = new Date();

  const [ordersRes, facts, planInfo, countsRes, subscription] = await Promise.all([
    listDashboardOrders(client, tenant.id, now).catch(() => null),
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
  const openCount = ordersRes?.openCount ?? null;
  // Convite pendente so quem gerencia equipe resolve (a tela Equipe
  // redireciona staff); para os demais, nao vira link morto.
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
        title="Hoje no restaurante"
        subtitle={`${tenant.name} · ${TENANT_STATUS_LABELS[tenant.status]}${day ? ` · ${formatDate(day.todayKey)}` : ""}`}
      >
        {openCount !== null && (
          <Link
            href="/manager/orders"
            className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 py-2 text-base font-extrabold ${
              openCount > 0
                ? "bg-brand-600 text-white"
                : "border border-ink-200 bg-white text-ink-800"
            }`}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${openCount > 0 ? "animate-pulse bg-white" : "bg-brand-600"}`} aria-hidden="true" />
            {openCount > 0
              ? `${openCount} pedido(s) aberto(s) agora`
              : "Nenhum pedido aberto"}
          </Link>
        )}
      </IdentityHeader>

      {searchParams.error === "role" && (
        <div className="kg-alert-error" role="alert">
          Seu cargo ({manager.role}) é somente leitura no catálogo e nas configurações. Peça ao dono do restaurante
          para subir seu cargo para gerente.
        </div>
      )}

      {!day && (
        <p className="kg-alert-warn" role="alert">
          Não foi possível carregar os pedidos de hoje agora. Os números abaixo ficam em branco em vez de
          mostrar zero inventado — atualize a página em instantes.
        </p>
      )}

      {/* Como esta o dia: receita (so concluidos), pedidos, ticket, abertos. */}
      <section aria-label="Resumo de hoje" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&_.kg-card]:p-4 sm:[&_.kg-card]:p-5">
        <Card className="border-ink-900 bg-ink-900 text-white">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-brand-300">
            Receita de hoje
          </p>
          <p className="mt-1.5 break-words text-[26px] font-extrabold tabular-nums tracking-tight sm:text-4xl">
            {day ? formatBRL(day.revenueCents) : "—"}
          </p>
          <p className="mt-1.5 text-sm font-semibold text-ink-100">
            {day
              ? day.completedToday > 0
                ? `Só pedidos concluídos (${day.completedToday})`
                : "Nenhum pedido concluído hoje ainda"
              : "Indisponível agora"}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink-600">
            Pedidos de hoje
          </p>
          <p className="mt-1.5 text-[26px] font-extrabold tabular-nums tracking-tight text-ink-950 sm:text-4xl">
            {day ? day.ordersToday : "—"}
          </p>
          <p className="mt-1.5 text-sm font-semibold text-ink-600">
            {day
              ? `${day.completedToday} concluído(s)${day.cancelledToday > 0 ? ` · ${day.cancelledToday} cancelado(s)` : ""}`
              : "Indisponível agora"}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink-600">
            Ticket médio do dia
          </p>
          <p className="mt-1.5 break-words text-[26px] font-extrabold tabular-nums tracking-tight text-ink-950 sm:text-4xl">
            {day && day.completedToday > 0 ? formatBRL(day.ticketMedioCents) : "—"}
          </p>
          <p className="mt-1.5 text-sm font-semibold text-ink-600">
            {day && day.completedToday > 0
              ? "Receita ÷ pedidos concluídos"
              : "Aparece no primeiro concluído"}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink-600">
            Abertos agora
          </p>
          <p className="mt-1.5 text-[26px] font-extrabold tabular-nums tracking-tight text-ink-950 sm:text-4xl">
            {openCount ?? "—"}
          </p>
          <p className="mt-1.5 text-sm font-semibold text-ink-600">
            {openCount !== null && openCount > 0 ? (
              <Link href="/manager/orders" className="font-bold text-brand-700 underline underline-offset-4">
                Abrir a fila de pedidos
              </Link>
            ) : (
              "Nada esperando ação"
            )}
          </p>
        </Card>
      </section>

      {day?.isEmptyDay && openCount === 0 && (
        <Card>
          <h2 className="kg-section-title">Nenhum pedido hoje ainda</h2>
          <p className="mt-1 text-base leading-relaxed text-ink-700">
            Quando o primeiro pedido entrar pelo cardápio, ele aparece aqui e na fila de pedidos.
            Enquanto isso, confira o que ajuda a vender:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/manager/qr" className="inline-flex min-h-11 items-center rounded-full bg-brand-600 px-4 py-2 text-base font-bold text-white">
              QR Codes e mesas
            </Link>
            <Link href="/manager/catalog" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
              Cardápio
            </Link>
            {showTeamShortcut ? (
              <Link href="/manager/team" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
                Equipe
              </Link>
            ) : (
              <Link href="/manager/orders" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
                Pedidos
              </Link>
            )}
          </div>
        </Card>
      )}

      {day && day.openOrders.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="kg-section-title">Pedidos abertos agora</h2>
            <Link href="/manager/orders" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
              Abrir pedidos
            </Link>
          </div>
          {day.isEmptyDay && (
            <p className="mt-1 text-base leading-relaxed text-ink-700">
              Nenhum pedido novo hoje ainda — mas há pedido aberto de antes pedindo ação:
            </p>
          )}
          <ul className="mt-2 flex flex-col">
            {day.openOrders.slice(0, OPEN_ORDERS_SHOWN).map((order) => (
              <li key={order.id} className="border-b border-ink-100 last:border-0">
                <Link
                  href="/manager/orders"
                  className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5"
                >
                  <span className="min-w-0 text-base text-ink-900">
                    <strong>{order.short_code ?? "Pedido"}</strong> · {destinationLabel(order)} ·{" "}
                    {ORDER_STATUS_LABELS[order.status]} ·{" "}
                    <span className="tabular-nums text-ink-600">
                      {formatDate(order.created_at) === formatDate(day.todayKey)
                        ? formatTime(order.created_at)
                        : `${formatDate(order.created_at)} ${formatTime(order.created_at)}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
                    <span className="font-semibold tabular-nums text-ink-900">
                      {formatBRL(order.total_cents)}
                    </span>
                    <span className="rounded-full bg-brand-100 px-3 py-1 text-sm font-bold text-brand-900">
                      {nextStepLabel(order)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {openCount !== null && openCount > OPEN_ORDERS_SHOWN && (
            <p className="mt-2 text-base text-ink-700">
              E mais {openCount - OPEN_ORDERS_SHOWN} pedido(s) aberto(s) na{" "}
              <Link href="/manager/orders" className="font-bold text-brand-700 underline underline-offset-4">
                fila de pedidos
              </Link>
              .
            </p>
          )}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="kg-section-title">Pendências</h2>
          {pendencies.length === 0 ? (
            <p className="mt-1 text-base leading-relaxed text-ink-700">
              {factsIncomplete
                ? "Não foi possível conferir todas as pendências agora."
                : "Nenhuma pendência encontrada: cardápio aceitando pedidos, sem convite parado, foto ou adicional solto."}
            </p>
          ) : (
            <ul className="mt-2 flex flex-col">
              {pendencies.map((pendency) => (
                <li
                  key={pendency.kind}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-ink-100 py-3 last:border-0"
                >
                  <span className="min-w-0 flex-1 basis-56">
                    <strong className="block text-base text-ink-950">{pendency.title}</strong>
                    <span className="mt-0.5 block text-sm leading-relaxed text-ink-600">
                      {pendency.detail}
                    </span>
                  </span>
                  <Link
                    href={pendency.href}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900"
                  >
                    {pendency.actionLabel}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {pendencies.length > 0 && factsIncomplete && (
            <p className="mt-2 text-sm text-ink-600">
              Algumas pendências não puderam ser conferidas agora.
            </p>
          )}
        </Card>

        <Card>
          <h2 className="kg-section-title">Mais vendidos de hoje</h2>
          {!day ? (
            <p className="mt-1 text-base leading-relaxed text-ink-700">Indisponível agora.</p>
          ) : day.topProducts.length === 0 ? (
            <p className="mt-1 text-base leading-relaxed text-ink-700">
              Sem vendas concluídas hoje ainda. O ranking aparece com o primeiro pedido concluído.
            </p>
          ) : (
            <ul className="mt-2 flex flex-col">
              {day.topProducts.map((product, index) => (
                <li
                  key={product.name}
                  className="flex items-center justify-between gap-3 border-b border-ink-100 py-2.5 text-base last:border-0"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-900 text-xs font-extrabold text-white">
                      {index + 1}
                    </span>
                    <span className="min-w-0 break-words font-medium text-ink-900">
                      {product.name} <span className="text-ink-600">({product.quantity}x)</span>
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums text-ink-900">
                    {formatBRL(product.revenueCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-sm text-ink-600">
            Detalhe completo no{" "}
            <Link href="/manager/finance?period=today" className="font-bold text-brand-700 underline underline-offset-4">
              Financeiro de hoje
            </Link>
            .
          </p>
        </Card>
      </div>

      {/* Cadastro e assinatura: resumo discreto, fora da primeira tela. */}
      <Card>
        <h2 className="kg-section-title">Cardápio e cadastro</h2>
        <p className="mt-1 text-base leading-relaxed text-ink-700">
          {categoryCount ?? "—"} categoria(s) · {productCount ?? "—"} produto(s) ·{" "}
          {imageCount ?? "—"} imagem(ns) · {addonGroupCount ?? "—"} grupo(s) de adicionais
          <span className="text-ink-600">
            {" "}
            (limites do plano: {planInfo.limits.max_categories} categorias,{" "}
            {planInfo.limits.max_products} produtos, {planInfo.limits.max_images} imagens,{" "}
            {planInfo.limits.max_addon_groups} grupos)
          </span>
          .
        </p>
        {planInfo.source === "fallback-start" && (
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            Este restaurante ainda não tem plano associado no Master; os limites acima são os
            propostos do Food Start até o operador confirmar o plano.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/manager/catalog" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
            Cardápio
          </Link>
          <Link href="/manager/addons" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
            Adicionais
          </Link>
          <Link href="/manager/identity" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
            Identidade visual
          </Link>
          <Link href="/manager/qr" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
            QR Codes e mesas
          </Link>
          <Link href="/manager/domains" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
            Domínios
          </Link>
        </div>
        <p className="mt-4 border-t border-ink-100 pt-3 text-sm leading-relaxed text-ink-600">
          Assinatura:{" "}
          {subscription ? (
            <>
              <strong className="text-ink-900">{plan?.name ?? "—"}</strong>
              {typeof plan?.price_cents === "number" ? ` · ${formatBRL(plan.price_cents)}/mês` : ""} ·{" "}
              {String(subscription.status)} · próximo vencimento{" "}
              {formatDate(subscription.next_billing_at as string | null)}
            </>
          ) : (
            "nenhuma assinatura registrada para este restaurante"
          )}
          {" · "}
          <Link href="/manager/subscription" className="font-bold text-brand-700 underline underline-offset-4">
            Ver assinatura
          </Link>
        </p>
      </Card>
    </div>
  );
}
