import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function CourierLoading() {
  return <LoadingSkeleton label="Carregando entregas…" variant="list" />;
}
