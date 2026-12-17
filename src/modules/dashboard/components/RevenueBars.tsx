"use client";

/**
 * Gráfico de faturamento interativo (Parte A): cada barra é um
 * botão de verdade — tocar/clique/teclado seleciona o bloco e o
 * painel abaixo mostra valor, pedidos concluídos e participação,
 * com links que abrem Pedidos/Financeiro já filtrados naquele
 * bloco/dia/mês. Valores chegam formatados do servidor (dado real
 * de summarizePeriod); aqui só mora a seleção.
 *
 * Acessibilidade: aria-pressed na barra selecionada, rótulo completo
 * por barra (bloco + valor + pedidos), foco visível e botões
 * Anterior/Próximo no detalhe — no mês são até 31 barras estreitas,
 * e ninguém deve depender de acertar uma barrinha de 10px.
 */
import Link from "next/link";
import { useState } from "react";

export interface RevenueBarItem {
  label: string;
  detailLabel: string;
  revenueLabel: string;
  orders: number;
  sharePercent: number;
  /** Altura da barra em % da maior (mínimo visual aplicado aqui). */
  heightPercent: number;
  /** Destinos já filtrados; null = bloco ainda não começou. */
  ordersHref: string | null;
  financeHref: string | null;
}

export function RevenueBars({ bars, totalLabel }: { bars: RevenueBarItem[]; totalLabel: string }) {
  const [selected, setSelected] = useState(() => {
    // Começa no bloco de maior faturamento: o detalhe já abre útil.
    let best = 0;
    bars.forEach((bar, i) => {
      if (bar.heightPercent > bars[best].heightPercent) best = i;
    });
    return best;
  });
  // Troca de período muda a quantidade de barras: nunca estoura.
  const safeSelected = Math.min(selected, bars.length - 1);
  const bar = bars[safeSelected];
  if (!bar) return null;

  return (
    <div>
      <div
        className="mt-3 flex items-stretch gap-1 sm:gap-1.5"
        role="group"
        aria-label={`Gráfico de faturamento: total ${totalLabel}. Toque numa barra para detalhar o bloco.`}
      >
        {bars.map((item, i) => {
          const active = i === safeSelected;
          return (
            <button
              key={`${item.detailLabel}-${i}`}
              type="button"
              aria-pressed={active}
              aria-label={`${item.detailLabel}: ${item.revenueLabel}, ${item.orders} pedido(s) concluído(s). Detalhar.`}
              onClick={() => setSelected(i)}
              className="flex min-h-11 min-w-0 flex-1 flex-col items-stretch justify-end gap-1 rounded-lg px-0.5 pb-1 pt-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--kg-focus)]"
              style={active ? { background: "var(--kg-surface-2)", boxShadow: "inset 0 0 0 1px var(--kg-border-strong)" } : undefined}
            >
              <span className="flex h-24 items-end sm:h-28" aria-hidden="true">
                <span
                  className="w-full rounded-t-md"
                  style={{
                    height: `${Math.max(3, item.heightPercent)}%`,
                    minHeight: 3,
                    background: active ? "var(--kg-chart-alt)" : "var(--kg-chart)",
                    opacity: item.orders === 0 && !active ? 0.35 : 1,
                  }}
                />
              </span>
              <span
                aria-hidden="true"
                className="min-w-0 truncate text-center text-xs font-semibold"
                style={{ color: active ? "var(--kg-text)" : "var(--kg-muted)", fontWeight: active ? 800 : 600 }}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="mt-3 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3.5 py-3"
        aria-live="polite"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="min-w-0 break-words text-base font-extrabold text-[var(--kg-text)]">{bar.detailLabel}</p>
          <p className="shrink-0 text-xl font-extrabold tabular-nums text-[var(--kg-text)]">{bar.revenueLabel}</p>
        </div>
        <p className="mt-0.5 text-sm font-semibold text-[var(--kg-muted)]">
          {bar.orders} pedido(s) concluído(s) · {bar.sharePercent}% do faturamento do período
        </p>
        {bar.ordersHref && bar.financeHref ? (
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Link
              href={bar.ordersHref}
              className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold"
            >
              Ver pedidos deste bloco
            </Link>
            <Link
              href={bar.financeHref}
              className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold"
            >
              Financeiro deste bloco
            </Link>
          </div>
        ) : (
          <p className="mt-2 text-sm font-semibold text-[var(--kg-muted)]">
            Este bloco ainda não começou — nada para filtrar ainda.
          </p>
        )}
        {bars.length > 1 && (
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              disabled={safeSelected === 0}
              onClick={() => setSelected(Math.max(0, safeSelected - 1))}
              className="kg-btn-secondary inline-flex min-h-11 flex-1 items-center justify-center rounded-full px-3 py-2 text-base font-bold disabled:opacity-40"
            >
              ← Anterior
            </button>
            <button
              type="button"
              disabled={safeSelected === bars.length - 1}
              onClick={() => setSelected(Math.min(bars.length - 1, safeSelected + 1))}
              className="kg-btn-secondary inline-flex min-h-11 flex-1 items-center justify-center rounded-full px-3 py-2 text-base font-bold disabled:opacity-40"
            >
              Próximo →
            </button>
          </div>
        )}
      </div>
      <p className="kg-help mt-2">Toque numa barra para detalhar o bloco e filtrar pedidos e financeiro.</p>
    </div>
  );
}
