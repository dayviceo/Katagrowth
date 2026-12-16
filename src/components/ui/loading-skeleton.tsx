/**
 * Esqueleto discreto de carregamento do painel (Sprint 2 Confiança
 * P1, Parte B). Usado pelos loading.tsx de cada área: a navegação
 * mostra na hora que a tela está vindo (com o rótulo do que está
 * carregando), em vez de parecer travada na tela anterior.
 * Sem animação além do pulse suave; prefers-reduced-motion já é
 * respeitado globalmente em globals.css.
 */
export type LoadingSkeletonVariant = "cards" | "list" | "grid" | "form" | "dark";

function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded ${className}`} aria-hidden="true" />;
}

export function LoadingSkeleton({
  label = "Carregando…",
  variant = "cards",
}: {
  label?: string;
  variant?: LoadingSkeletonVariant;
}) {
  if (variant === "dark") {
    // Cozinha (TV): esqueleto escuro, sem flash claro entre telas.
    return (
      <div className="rounded-2xl bg-ink-950 p-4 sm:p-5" role="status" aria-busy="true" aria-label={label}>
        <p className="flex items-center gap-2.5 text-lg font-bold text-white">
          <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
          {label}
        </p>
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          {[0, 1, 2].map((column) => (
            <div key={column}>
              <Bar className="h-8 w-40 max-w-full bg-ink-800" />
              <div className="mt-3 rounded-2xl border border-ink-700 bg-ink-900 p-5">
                <Bar className="h-6 w-32 max-w-full bg-ink-800" />
                <Bar className="mt-4 h-7 w-full bg-ink-800" />
                <Bar className="mt-2 h-7 w-3/4 bg-ink-800" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5" role="status" aria-busy="true" aria-label={label}>
      <p className="flex items-center gap-2.5 text-base font-bold text-[var(--kg-muted)]">
        <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--kg-border)] border-t-brand-700" aria-hidden="true" />
        {label}
      </p>
      <Bar className="h-9 w-56 max-w-full rounded-full bg-[var(--kg-surface-2)]" />
      {variant === "cards" && (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="kg-card">
                <Bar className="h-4 w-24 max-w-full bg-[var(--kg-surface-2)]" />
                <Bar className="mt-3 h-8 w-16 bg-[var(--kg-surface-2)]" />
              </div>
            ))}
          </div>
          <div className="kg-card">
            <Bar className="h-5 w-40 max-w-full bg-[var(--kg-surface-2)]" />
            <Bar className="mt-4 h-24 rounded-2xl bg-[var(--kg-surface-2)]" />
          </div>
        </>
      )}
      {variant === "list" && (
        <div className="flex flex-col gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="kg-card">
              <Bar className="h-5 w-48 max-w-full bg-[var(--kg-surface-2)]" />
              <Bar className="mt-3 h-4 w-full bg-[var(--kg-surface-2)]" />
              <Bar className="mt-2 h-4 w-2/3 bg-[var(--kg-surface-2)]" />
            </div>
          ))}
        </div>
      )}
      {variant === "grid" && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="kg-card">
              <Bar className="h-20 w-full rounded-2xl bg-[var(--kg-surface-2)]" />
              <Bar className="mt-3 h-5 w-3/4 bg-[var(--kg-surface-2)]" />
              <Bar className="mt-2 h-4 w-1/2 bg-[var(--kg-surface-2)]" />
            </div>
          ))}
        </div>
      )}
      {variant === "form" && (
        <div className="kg-card">
          {[0, 1, 2].map((i) => (
            <div key={i} className={i > 0 ? "mt-5" : ""}>
              <Bar className="h-4 w-32 max-w-full bg-[var(--kg-surface-2)]" />
              <Bar className="mt-2 h-11 w-full rounded-xl bg-[var(--kg-surface-2)]" />
            </div>
          ))}
          <Bar className="mt-6 h-11 w-36 rounded-full bg-[var(--kg-surface-2)]" />
        </div>
      )}
    </div>
  );
}
