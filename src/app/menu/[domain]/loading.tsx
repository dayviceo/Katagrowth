/** Carregamento do cardapio publico. */
export default function MenuLoading() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10" role="status" aria-label="Carregando cardápio">
      <div className="h-40 animate-pulse rounded-[28px] bg-ink-100" />
      <div className="mx-auto mt-5 h-8 w-52 animate-pulse rounded-full bg-ink-100" />
      <div className="mt-8 flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3 rounded-3xl border border-ink-100 bg-white p-3 shadow-soft">
            <div className="h-24 w-24 shrink-0 animate-pulse rounded-2xl bg-cream-200" />
            <div className="flex-1"><div className="h-5 w-2/3 animate-pulse rounded bg-ink-100" /><div className="mt-2 h-4 w-full animate-pulse rounded bg-ink-50" /><div className="mt-3 h-6 w-20 animate-pulse rounded-full bg-ink-100" /></div>
          </div>
        ))}
      </div>
    </main>
  );
}
