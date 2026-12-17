/**
 * Carregamento da entrada do operador, nos mesmos tokens da tela.
 */
export default function MasterLoginLoading() {
  return (
    <main
      className="flex min-h-dvh items-center justify-center bg-[var(--kg-bg)] px-4 py-10 text-[var(--kg-text)]"
      role="status"
      aria-busy="true"
      aria-label="Carregando entrada do operador"
    >
      <div className="w-full max-w-md">
        <p className="flex items-center gap-2.5 text-base font-bold">
          <span
            className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--kg-border-strong)] border-t-[var(--kg-primary)]"
            aria-hidden="true"
          />
          Carregando…
        </p>
        <div className="kg-card mt-5 p-5 shadow-[var(--kg-shadow-lg)]" aria-hidden="true">
          {[0, 1].map((i) => (
            <div key={i} className={i > 0 ? "mt-5" : ""}>
              <div className="h-4 w-32 max-w-full kg-skeleton rounded" />
              <div className="mt-2 h-11 w-full kg-skeleton rounded-xl" />
            </div>
          ))}
          <div className="mt-6 h-11 w-36 kg-skeleton rounded-full" />
        </div>
      </div>
    </main>
  );
}
