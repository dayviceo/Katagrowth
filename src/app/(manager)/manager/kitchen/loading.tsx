import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function KitchenLoading() {
  return <LoadingSkeleton label="Carregando cozinha…" variant="dark" />;
}
