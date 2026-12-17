import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Componentes base do design system KataGrowth (rebrand fase 1).
 * Tokens semanticos em globals.css (--kg-*), claro e escuro.
 * Fase 2 (Pedidos/pagamento/Mais/Avisos/cupom) reusa estes mesmos.
 */
export type StatusTone = "new" | "prep" | "ready" | "late";

const STATUS_CLASS: Record<StatusTone, string> = {
  new: "kg-status-new",
  prep: "kg-status-prep",
  ready: "kg-status-ready",
  late: "kg-status-late",
};

export function StatusChip({ tone, children, className = "" }: { tone: StatusTone; children: ReactNode; className?: string }) {
  return <span className={`kg-badge ${STATUS_CLASS[tone]} ${className}`}>{children}</span>;
}

export function CounterPill({ value, label }: { value: number; label?: string }) {
  return (
    <span className="kg-counter" aria-label={label}>
      {value}
    </span>
  );
}

/** Abas segmentadas por link (periodo, tipo) com ativo acessível. */
export function SegmentedTabs({
  items,
  ariaLabel,
}: {
  items: { href: string; label: string; active: boolean }[];
  ariaLabel: string;
}) {
  return (
    <nav className="kg-segmented" aria-label={ariaLabel}>
      {items.map((item) => (
        <Link key={item.href} href={item.href} className="kg-segment" aria-current={item.active ? "page" : undefined}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function MetricCard({
  label,
  value,
  note,
  highlight = false,
  href,
  actionLabel,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  highlight?: boolean;
  /**
   * Destino real do card (métrica nunca é só decorativa): com href o
   * card inteiro vira link e mostra a ação; sem href, como antes.
   */
  href?: string;
  actionLabel?: string;
}) {
  const content = (
    <>
      <p className="kg-metric-label" style={highlight ? { color: "var(--kg-on-primary)" } : undefined}>{label}</p>
      <p className="kg-metric-value" style={highlight ? { color: "var(--kg-on-primary)" } : undefined}>{value}</p>
      {note && <p className="kg-metric-note" style={highlight ? { color: "var(--kg-on-primary)" } : undefined}>{note}</p>}
      {href && actionLabel && (
        <p
          className="mt-2 text-sm font-extrabold underline underline-offset-4"
          style={{ color: highlight ? "var(--kg-on-primary)" : "var(--kg-on-primary-soft)" }}
        >
          {actionLabel} <span aria-hidden="true">→</span>
        </p>
      )}
    </>
  );
  const style = highlight
    ? { background: "var(--kg-primary)", color: "var(--kg-on-primary)", borderColor: "transparent" }
    : undefined;
  if (href) {
    return (
      <Link
        href={href}
        aria-label={actionLabel ? `${label}: ${actionLabel}` : label}
        className="kg-card block h-full transition-transform focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kg-focus)]"
        style={style}
      >
        {content}
      </Link>
    );
  }
  return (
    <div className="kg-card" style={style}>
      {content}
    </div>
  );
}
