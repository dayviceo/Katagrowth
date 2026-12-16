import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function SubscriptionLoading() {
  return <LoadingSkeleton label="Carregando assinatura…" variant="cards" />;
}
