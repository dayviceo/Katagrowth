import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function DomainsLoading() {
  return <LoadingSkeleton label="Carregando domínios…" variant="form" />;
}
