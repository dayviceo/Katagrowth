import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento do convite da equipe, opaco nos tokens. */
export default function ConviteLoading() {
  return (
    <main className="min-h-dvh bg-[var(--kg-surface-2)] px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <LoadingSkeleton label="Carregando convite…" variant="form" cover={false} />
      </div>
    </main>
  );
}
