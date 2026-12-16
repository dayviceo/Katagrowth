import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function TeamLoading() {
  return <LoadingSkeleton label="Carregando equipe…" variant="list" />;
}
