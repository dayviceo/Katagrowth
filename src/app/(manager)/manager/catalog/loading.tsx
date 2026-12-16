import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function CatalogLoading() {
  return <LoadingSkeleton label="Carregando cardápio…" variant="grid" />;
}
