/** Carregamento do cardápio público: blocos neutros, sem texto ilegível. */
export default function MenuLoading() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10" role="status" aria-label="Carregando cardápio">
      <div className="h-40 animate-pulse rounded-2xl bg-ink-100" aria-hidden="true" />
      <div className="mx-auto mt-5 h-8 w-52 max-w-full animate-pulse rounded-full bg-ink-100" aria-hidden="true" />
      <div className="mt-8 flex flex-col gap-3" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3 rounded-2xl border border-ink-200 bg-white p-3 shadow-soft">
            <div className="h-24 w-24 shrink-0 animate-pulse rounded-xl bg-cream-200" />
            <div className="min-w-0 flex-1">
              <div className="h-5 w-2/3 animate-pulse rounded bg-ink-100" />
              <div className="mt-2 h-4 w-full animate-pulse rounded bg-cream-100" />
              <div className="mt-3 h-6 w-20 animate-pulse rounded-full bg-ink-100" />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6 text-center text-base font-medium text-ink-700">Carregando cardápio…</p>
    </main>
  );
}
