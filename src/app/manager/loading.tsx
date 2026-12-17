import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/**
 * Carregamento das telas de entrada do painel (login, cadastro,
 * conta suspensa): página opaca nos tokens, sem a tela anterior
 * segurando sem feedback (P1-9).
 */
export default function ManagerEntryLoading() {
  return (
    <main className="min-h-dvh bg-[var(--kg-surface-2)] px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <LoadingSkeleton label="Carregando entrada do painel…" variant="form" cover={false} />
      </div>
    </main>
  );
}
