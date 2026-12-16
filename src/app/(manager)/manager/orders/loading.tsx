import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function OrdersLoading() {
  return <LoadingSkeleton label="Carregando pedidos…" variant="list" />;
}
