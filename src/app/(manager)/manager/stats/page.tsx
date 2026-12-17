// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { formatBRL, formatDate } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  FINANCE_PERIODS, parseCustomRange, periodRange, periodRangeLabel, spDateKey,
  type FinancePeriod,
} from "@/modules/finance/calc";
import { deltaPercent, previousRange, summarizeStats } from "@/modules/stats/calc";
import { listStatsOrders, listStatusEvents } from "@/modules/stats/service";
import { completedOrdersHref, financeRangeHref } from "@/modules/dashboard/dashboard";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const pct = (v: number | null) => (v === null ? "—" : `${String(v).replace(".", ",")}%`);
const deltaLabel = (v: number | null) =>
  v === null ? "sem base no período anterior" : `${v > 0 ? "+" : ""}${String(v).replace(".", ",")}% vs. período anterior`;

/**
 * Estatísticas inteligente (P1 2026-12-17): substitui as contagens
 * mortas por decisão — pico, tempos, cancelamento, avaliação,
 * comparação e giro de mesa. Sem dado = "dados insuficientes".
 */
export default async function StatsPage({
  searchParams,
}: {
  searchParams: { period?: string; start?: string; end?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const period: FinancePeriod = FINANCE_PERIODS.some((p) => p.value === searchParams.period)
    ? (searchParams.period as FinancePeriod) : "30d";
  const now = new Date();
  const today = spDateKey(now);
  const custom = parseCustomRange(searchParams.start, searchParams.end);
  const range = periodRange(period, now, custom);
  const prev = previousRange(period, now, custom);

  const warnings: string[] = [];
  const [ordersRes, prevRes] = await Promise.allSettled([
    listStatsOrders(client, manager.tenantId, range),
    listStatsOrders(client, manager.tenantId, prev),
  ]);
  const orders = ordersRes.status === "fulfilled" ? ordersRes.value : [];
  if (ordersRes.status !== "fulfilled") warnings.push("Não foi possível carregar os pedidos das estatísticas agora.");
  const prevOrders = prevRes.status === "fulfilled" ? prevRes.value : [];
  const events = orders.length
    ? await listStatusEvents(client, manager.tenantId, orders.map((o) => o.id)).catch(() => {
        warnings.push("Tempos de preparo/entrega indisponíveis agora.");
        return [];
      })
    : [];
  const s = summarizeStats(orders, events);
  const p = summarizeStats(prevOrders, []);
  const maxHeat = Math.max(1, ...s.heatmap.flat());
  const hours = Array.from({ length: 24 }, (_, h) => h);
  // Destinos das métricas: mesmo período, já filtrado nas telas reais.
  const financeHref = financeRangeHref(range.start, range.end);
  const completedHref = completedOrdersHref({ startKey: range.start, endKey: range.end });
  const cancelledHref = `/manager/orders?status=cancelled&de=${range.start}&fim=${range.end}`;

  return (
    <div className={`${pageIdentityClass("analysis")} flex flex-col gap-5 tabular-nums`}>
      <IdentityHeader
        identity="analysis"
        title="Estatísticas"
        subtitle={<>Pico, tempos, cancelamentos e avaliação. Receita detalhada no{" "}
          <Link href="/manager/finance" className="font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">Financeiro</Link>.</>}
      />
      <nav className="flex flex-wrap gap-2" aria-label="Período">
        {FINANCE_PERIODS.map((item) => (
          <Link key={item.value} href={`/manager/stats?period=${item.value}`}
            aria-current={period === item.value ? "page" : undefined}
            className={`kg-chip ${period === item.value ? "kg-active" : "border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]"}`}>
            {item.label}
          </Link>
        ))}
      </nav>
      <p className="-mt-2 text-base font-semibold text-[var(--kg-text)]">
        Mostrando: {periodRangeLabel(period, now, custom)}.
      </p>
      {period === "custom" && (
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="period" value="custom" />
          <label className="kg-label">De<Input name="start" type="date" required defaultValue={custom?.start ?? today} /></label>
          <label className="kg-label">Até<Input name="end" type="date" required defaultValue={custom?.end ?? today} /></label>
          <Button type="submit" variant="secondary">Aplicar período</Button>
        </form>
      )}
      {warnings.map((w) => (
        <p key={w} className="kg-alert-warn" role="alert">{w} O restante da página continua utilizável.</p>
      ))}

      {s.orders === 0 ? (
        <Card>
          <h2 className="kg-section-title">Dados insuficientes</h2>
          <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
            Nenhum pedido neste período — nada para medir ainda. Assim que os pedidos entrarem,
            pico, tempos, cancelamentos e avaliação aparecem aqui com número real.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/manager/qr" className="kg-btn-primary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
              QR Codes e mesas
            </Link>
            <Link href="/manager/orders" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold">
              Abrir pedidos
            </Link>
          </div>
        </Card>
      ) : (
        <>
          <div className="kg-rise kg-rise-1 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 [&_.kg-card]:h-full [&_.kg-card]:p-4 sm:[&_.kg-card]:p-5">
            <Link href={financeHref} aria-label="Receita de concluídos: abrir Financeiro do período" className="block h-full rounded-[var(--kg-radius-lg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kg-focus)]">
            <Card>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Receita de concluídos</p>
              <p className="mt-1 break-words text-2xl font-extrabold text-[var(--kg-text)]">{formatBRL(s.revenueCents)}</p>
              <p className="mt-1 text-sm font-semibold text-[var(--kg-muted)]">{deltaLabel(deltaPercent(s.revenueCents, p.revenueCents))}</p>
              <p className="mt-2 text-sm font-extrabold text-[var(--kg-on-primary-soft)] underline underline-offset-4">Financeiro do período <span aria-hidden="true">→</span></p>
            </Card>
            </Link>
            <Link href={completedHref} aria-label="Pedidos: ver concluídos do período" className="block h-full rounded-[var(--kg-radius-lg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kg-focus)]">
            <Card>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Pedidos</p>
              <p className="mt-1 text-2xl font-extrabold text-[var(--kg-text)]">{s.orders}</p>
              <p className="mt-1 text-sm font-semibold text-[var(--kg-muted)]">{s.completed} concluídos · {deltaLabel(deltaPercent(s.orders, p.orders))}</p>
              <p className="mt-2 text-sm font-extrabold text-[var(--kg-on-primary-soft)] underline underline-offset-4">Ver concluídos do período <span aria-hidden="true">→</span></p>
            </Card>
            </Link>
            <Link href={financeHref} aria-label="Ticket médio: detalhar no Financeiro do período" className="block h-full rounded-[var(--kg-radius-lg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kg-focus)]">
            <Card>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Ticket médio</p>
              <p className="mt-1 break-words text-2xl font-extrabold text-[var(--kg-text)]">{s.ticketCents === null ? "—" : formatBRL(s.ticketCents)}</p>
              <p className="mt-1 text-sm font-semibold text-[var(--kg-muted)]">{s.ticketCents !== null && p.ticketCents !== null ? deltaLabel(deltaPercent(s.ticketCents, p.ticketCents)) : "sem base no período anterior"}</p>
              <p className="mt-2 text-sm font-extrabold text-[var(--kg-on-primary-soft)] underline underline-offset-4">Detalhar no Financeiro <span aria-hidden="true">→</span></p>
            </Card>
            </Link>
            <Link href="#notas-baixas" aria-label="Avaliação média: ver notas baixas recentes" className="block h-full rounded-[var(--kg-radius-lg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kg-focus)]">
            <Card>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Avaliação média</p>
              <p className="mt-1 text-2xl font-extrabold text-[var(--kg-text)]">{s.ratingAvg === null ? "—" : `${String(s.ratingAvg).replace(".", ",")} de 5`}</p>
              <p className="mt-1 text-sm font-semibold text-[var(--kg-muted)]">
                {s.ratingCount > 0 ? `${s.ratingCount} avaliação(ões)${p.ratingAvg !== null ? ` · antes ${String(p.ratingAvg).replace(".", ",")} de 5` : ""}` : "nenhuma avaliação no período"}
              </p>
              <p className="mt-2 text-sm font-extrabold text-[var(--kg-on-primary-soft)] underline underline-offset-4">
                {s.ratingCount > 0 ? "Ver notas baixas recentes" : "Ver avaliações do período"} <span aria-hidden="true">↓</span>
              </p>
            </Card>
            </Link>
          </div>

          <Card>
            <h2 className="kg-section-title">Horário de pico</h2>
            {s.peak ? (
              <p className="mt-1 text-base font-semibold text-[var(--kg-text)]">
                Pico: {WEEKDAYS[s.peak.weekday]} às {String(s.peak.hour).padStart(2, "0")}h — {s.peak.orders} pedido(s).
                Reforce equipe e preparo antes desse horário.
              </p>
            ) : null}
            <div className="mt-3 overflow-x-auto pb-1">
              <table className="border-separate" style={{ borderSpacing: 2 }} aria-label="Mapa de calor de pedidos por dia da semana e hora">
                <caption className="sr-only">Pedidos criados por dia da semana e hora, no período selecionado. O pico está resumido em texto acima da tabela.</caption>
                <thead>
                  <tr>
                    <th className="pr-1 text-left text-xs font-bold text-[var(--kg-muted)]">Dia</th>
                    {hours.map((h) => (
                      <th key={h} className="w-6 text-center text-xs font-bold text-[var(--kg-muted)]">
                        {h % 3 === 0 ? h : ""}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.heatmap.map((row, weekday) => (
                    <tr key={weekday}>
                      <th className="pr-1 text-left text-xs font-bold text-[var(--kg-text)]">{WEEKDAYS[weekday]}</th>
                      {row.map((count, hour) => (
                        <td key={hour} title={`${WEEKDAYS[weekday]} ${String(hour).padStart(2, "0")}h: ${count} pedido(s)`}
                          className="h-6 w-6 rounded text-center text-xs font-bold"
                          style={{
                            // Intensidade no fundo via color-mix, texto sempre
                            // em tinta cheia (contraste AA nos dois temas).
                            background: count === 0
                              ? "var(--kg-surface-2)"
                              : `color-mix(in srgb, var(--kg-chart) ${Math.round(20 + 55 * (count / maxHeat))}%, var(--kg-surface))`,
                            color: count === 0 ? "var(--kg-muted)" : "var(--kg-text)",
                          }}>
                          {count > 0 ? count : ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-sm font-semibold text-[var(--kg-muted)]">Cada célula: pedidos criados naquele dia/hora (horário de Brasília).</p>
          </Card>

          <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="kg-section-title">Tempos da operação</h2>
              <ul className="mt-3 flex flex-col gap-3 text-base text-[var(--kg-text)]">
                <li>
                  <strong>Preparo médio:</strong>{" "}
                  {s.prepMinutesAvg === null
                    ? "dados insuficientes (sem registro de pronto/concluído no período)"
                    : `${s.prepMinutesAvg} min (base: ${s.prepSample} pedido(s))`}
                </li>
                <li>
                  <strong>Entrega média (pronto → entregue):</strong>{" "}
                  {s.deliveryMinutesAvg === null
                    ? "dados insuficientes (delivery precisa passar por “pronto”)"
                    : `${s.deliveryMinutesAvg} min (base: ${s.deliverySample} pedido(s))`}
                </li>
                <li>
                  <strong>Giro de mesa:</strong>{" "}
                  {s.tableTurns === null
                    ? "dados insuficientes (sem pedido de mesa concluído)"
                    : `${String(s.tableTurns).replace(".", ",")} pedido(s) por mesa usada (${s.tablesUsed} mesa(s))`}
                </li>
              </ul>
              <p className="mt-3">
                <Link href={completedHref} className="font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">
                  Ver concluídos do período →
                </Link>
              </p>
            </Card>

            <Card>
              <h2 className="kg-section-title">Cancelamentos</h2>
              {s.cancelled === 0 ? (
                <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">Nenhum cancelamento no período. 🎉</p>
              ) : (
                <>
                  <p className="mt-2 text-base font-semibold text-[var(--kg-text)]">
                    {s.cancelled} de {s.orders} pedidos ({pct(s.cancelPercent)}) — cliente: {s.cancelledBy.customer},
                    restaurante: {s.cancelledBy.restaurant}
                    {s.cancelledBy.unknown > 0 ? `, sem registro: ${s.cancelledBy.unknown}` : ""}.
                  </p>
                  <ul className="mt-3 flex flex-col gap-2 text-base">
                    {s.cancelReasons.map((r) => (
                      <li key={r.reason} className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 break-words font-semibold text-[var(--kg-text)]">{r.reason}</span>
                        <span className="shrink-0 font-extrabold tabular-nums text-[var(--kg-text)]">
                          {r.count} <span className="font-semibold text-[var(--kg-muted)]">({s.cancelled > 0 ? Math.round((r.count / s.cancelled) * 100) : 0}%)</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3">
                    <Link href={cancelledHref} className="font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">
                      Ver cancelados do período →
                    </Link>
                  </p>
                </>
              )}
            </Card>
          </div>

          <div id="notas-baixas" className="scroll-mt-24">
          <Card>
            <h2 className="kg-section-title">Notas baixas recentes (1–2 ★)</h2>
            {s.lowRatings.length === 0 ? (
              <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
                {s.ratingCount === 0 ? "Nenhuma avaliação no período ainda." : "Nenhuma nota baixa no período. 🎉"}
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {s.lowRatings.map((r, i) => (
                  <li key={i} className="rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-4 py-3">
                    <p className="font-extrabold text-[var(--kg-status-late-fg)]">
                      {r.rating} ★{r.rated_at ? ` · ${formatDate(r.rated_at)}` : ""}
                    </p>
                    <p className="mt-1 break-words text-base leading-relaxed text-[var(--kg-text)]">
                      {r.comment?.trim() ? r.comment : "Sem comentário do cliente."}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          </div>
        </>
      )}
    </div>
  );
}
