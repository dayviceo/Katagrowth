import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function StatsLoading() {
  return <LoadingSkeleton label="Carregando estatísticas…" variant="cards" />;
}
