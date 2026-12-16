import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function WaiterLoading() {
  return <LoadingSkeleton label="Carregando garçom…" variant="list" />;
}
