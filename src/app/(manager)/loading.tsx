/** Carregamento do painel: esqueleto com a cara do sistema. */
export default function ManagerLoading() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Carregando painel">
      <div className="h-9 w-56 max-w-full animate-pulse rounded-full bg-ink-100" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="kg-card"><div className="h-4 w-24 max-w-full animate-pulse rounded bg-ink-100" /><div className="mt-3 h-8 w-16 animate-pulse rounded bg-ink-100" /></div>
        ))}
      </div>
      <div className="kg-card"><div className="h-5 w-40 max-w-full animate-pulse rounded bg-ink-100" /><div className="mt-4 h-24 animate-pulse rounded-2xl bg-cream-100" /></div>
    </div>
  );
}
