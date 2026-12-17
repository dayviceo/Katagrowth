import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento de esqueci/redefinir senha, opaco nos tokens. */
export default function AuthLoading() {
  return (
    <main className="min-h-dvh bg-[var(--kg-surface-2)] px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <LoadingSkeleton label="Carregando…" variant="form" cover={false} />
      </div>
    </main>
  );
}
