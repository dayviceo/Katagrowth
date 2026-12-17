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
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  highlight?: boolean;
}) {
  return (
    <div
      className="kg-card"
      style={highlight ? { background: "var(--kg-primary)", color: "var(--kg-on-primary)", borderColor: "transparent" } : undefined}
    >
      <p className="kg-metric-label" style={highlight ? { color: "var(--kg-on-primary)" } : undefined}>{label}</p>
      <p className="kg-metric-value" style={highlight ? { color: "var(--kg-on-primary)" } : undefined}>{value}</p>
      {note && <p className="kg-metric-note" style={highlight ? { color: "var(--kg-on-primary)" } : undefined}>{note}</p>}
    </div>
  );
}
