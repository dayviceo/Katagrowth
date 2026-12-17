import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento do acompanhamento do pedido, opaco nos tokens. */
export default function PedidoLoading() {
  return (
    <main className="min-h-dvh bg-[var(--kg-bg)] px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <LoadingSkeleton label="Carregando seu pedido…" variant="list" cover={false} />
      </div>
    </main>
  );
}
