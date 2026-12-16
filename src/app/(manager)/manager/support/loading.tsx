import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function SupportLoading() {
  return <LoadingSkeleton label="Carregando suporte…" variant="form" />;
}
