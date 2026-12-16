import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function FinanceLoading() {
  return <LoadingSkeleton label="Carregando financeiro…" variant="cards" />;
}
