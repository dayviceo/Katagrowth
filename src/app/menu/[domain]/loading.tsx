/**
 * Carregamento do cardápio público nos tokens (P1-12): fundo opaco
 * do tema cobrindo a área e texto legível no claro e no escuro —
 * antes cores fixas claras sumiam no tema escuro (1,73:1).
 */
export default function MenuLoading() {
  return (
    <main className="min-h-dvh bg-[var(--kg-bg)] px-4 py-10">
      <div
        className="mx-auto w-full max-w-2xl"
        role="status"
        aria-busy="true"
        aria-label="Carregando cardápio"
      >
        <div className="h-40 animate-pulse rounded-2xl bg-[var(--kg-surface-2)]" aria-hidden="true" />
        <div className="mt-8 flex flex-col gap-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex gap-3 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] p-3 shadow-soft"
            >
              <div className="h-24 w-24 shrink-0 animate-pulse rounded-xl bg-[var(--kg-surface-2)]" />
              <div className="min-w-0 flex-1">
                <div className="h-5 w-2/3 animate-pulse rounded bg-[var(--kg-surface-2)]" />
                <div className="mt-2 h-4 w-full animate-pulse rounded bg-[var(--kg-surface-2)]" />
                <div className="mt-3 h-6 w-20 animate-pulse rounded-full bg-[var(--kg-surface-2)]" />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-6 flex items-center justify-center gap-2.5 text-center text-base font-bold text-[var(--kg-text)]">
          <span
            className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--kg-border-strong)] border-t-[var(--kg-primary)]"
            aria-hidden="true"
          />
          Carregando…
        </p>
      </div>
    </main>
  );
}
