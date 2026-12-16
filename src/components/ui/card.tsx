export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`kg-card ${className}`}>{children}</div>;
}

/** Cabecalho padrao de tela do Manager/Master. */
export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="kg-title">{title}</h1>
        {subtitle && <p className="kg-subtitle max-w-2xl">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/** Estado vazio bonito e util: explica e aponta o proximo passo. */
export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="kg-empty">{children}</div>;
}

const BADGE_TONES = {
  neutral: "bg-ink-50 text-ink-700",
  brand: "bg-brand-100 text-brand-800",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-red-800",
  blue: "bg-sky-100 text-sky-900",
} as const;

/** Selo de status consistente em todo o sistema. */
export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: keyof typeof BADGE_TONES;
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={`kg-badge ${BADGE_TONES[tone]} ${className}`}>{children}</span>;
}
