/**
 * Carregamento do login do Master. A tela é escura por desenho
 * (bg-ink-950 fixo), então o esqueleto acompanha esse fundo opaco
 * em vez de piscar claro — exceção consciente aos tokens de tema.
 */
export default function MasterLoginLoading() {
  return (
    <main
      className="flex min-h-dvh items-center justify-center bg-ink-950 px-4 py-10 text-white"
      role="status"
      aria-busy="true"
      aria-label="Carregando entrada do Master"
    >
      <div className="w-full max-w-md">
        <p className="flex items-center gap-2.5 text-base font-bold">
          <span
            className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-ink-700 border-t-white"
            aria-hidden="true"
          />
          Carregando…
        </p>
        <div className="mt-5 rounded-2xl border border-ink-800 bg-ink-900 p-5" aria-hidden="true">
          {[0, 1].map((i) => (
            <div key={i} className={i > 0 ? "mt-5" : ""}>
              <div className="h-4 w-32 max-w-full animate-pulse rounded bg-ink-800" />
              <div className="mt-2 h-11 w-full animate-pulse rounded-xl bg-ink-800" />
            </div>
          ))}
          <div className="mt-6 h-11 w-36 animate-pulse rounded-full bg-ink-800" />
        </div>
      </div>
    </main>
  );
}
