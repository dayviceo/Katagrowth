/**
 * Esqueleto de carregamento (auditoria UX comercial 2026-12-16,
 * P1-2/P1-9/P1-12). Usado pelos loading.tsx de cada área.
 *
 * Regras contra a "transição fantasma":
 * - fundo opaco tokenizado cobrindo a área: a tela anterior nunca
 *   aparece misturada atrás do esqueleto;
 * - texto visível curto e genérico ("Carregando…"): o rótulo
 *   específico vai só no aria-label, sem duplicar o título da tela
 *   que está vindo nem o da que está saindo;
 * - sem barra imitando título de página;
 * - cores só de tokens --kg-*: claro e escuro legíveis, inclusive
 *   na Cozinha (antes sempre escura, com flash preto no tema claro).
 */
export type LoadingSkeletonVariant = "cards" | "list" | "grid" | "form" | "kitchen";

function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded bg-[var(--kg-surface-2)] ${className}`} aria-hidden="true" />;
}

export function LoadingSkeleton({
  label = "Carregando…",
  variant = "cards",
  cover = true,
}: {
  /** Rótulo para leitor de tela (ex.: "Carregando pedidos"). */
  label?: string;
  variant?: LoadingSkeletonVariant;
  /**
   * true (padrão): cobre a área com o fundo opaco do tema.
   * false: quem chama já deu fundo opaco à página inteira
   * (telas de entrada em --kg-surface-2).
   */
  cover?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-5 ${cover ? "min-h-[60dvh] bg-[var(--kg-bg)]" : ""}`}
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      <p className="flex items-center gap-2.5 text-base font-bold text-[var(--kg-text)]">
        <span
          className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--kg-border-strong)] border-t-[var(--kg-primary)]"
          aria-hidden="true"
        />
        Carregando…
      </p>
      {variant === "cards" && (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="kg-card">
                <Bar className="h-4 w-24 max-w-full" />
                <Bar className="mt-3 h-8 w-16" />
              </div>
            ))}
          </div>
          <div className="kg-card">
            <Bar className="h-5 w-40 max-w-full" />
            <Bar className="mt-4 h-24 rounded-2xl" />
          </div>
        </>
      )}
      {variant === "list" && (
        <div className="flex flex-col gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="kg-card">
              <Bar className="h-5 w-48 max-w-full" />
              <Bar className="mt-3 h-4 w-full" />
              <Bar className="mt-2 h-4 w-2/3" />
            </div>
          ))}
        </div>
      )}
      {variant === "grid" && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="kg-card">
              <Bar className="h-20 w-full rounded-2xl" />
              <Bar className="mt-3 h-5 w-3/4" />
              <Bar className="mt-2 h-4 w-1/2" />
            </div>
          ))}
        </div>
      )}
      {variant === "form" && (
        <div className="kg-card">
          {[0, 1, 2].map((i) => (
            <div key={i} className={i > 0 ? "mt-5" : ""}>
              <Bar className="h-4 w-32 max-w-full" />
              <Bar className="mt-2 h-11 w-full rounded-xl" />
            </div>
          ))}
          <Bar className="mt-6 h-11 w-36 rounded-full" />
        </div>
      )}
      {variant === "kitchen" && (
        <div className="grid gap-5 lg:grid-cols-3">
          {[0, 1, 2].map((column) => (
            <div key={column}>
              <Bar className="h-8 w-40 max-w-full" />
              <div className="kg-card mt-3">
                <Bar className="h-6 w-32 max-w-full" />
                <Bar className="mt-4 h-7 w-full" />
                <Bar className="mt-2 h-7 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
