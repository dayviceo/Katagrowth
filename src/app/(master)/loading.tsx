import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento do Master: esqueleto opaco nos tokens, sem título duplicado. */
export default function MasterLoading() {
  return <LoadingSkeleton label="Carregando área do operador…" variant="cards" />;
}
