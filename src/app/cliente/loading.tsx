import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento da conta do cliente (login/cadastro), opaco nos tokens. */
export default function ClienteLoading() {
  return (
    <main className="min-h-dvh bg-[var(--kg-surface-2)] px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <LoadingSkeleton label="Carregando sua conta…" variant="form" cover={false} />
      </div>
    </main>
  );
}
