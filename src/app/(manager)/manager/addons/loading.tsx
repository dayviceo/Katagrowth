import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function AddonsLoading() {
  return <LoadingSkeleton label="Carregando adicionais…" variant="grid" />;
}
