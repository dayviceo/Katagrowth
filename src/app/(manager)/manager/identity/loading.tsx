import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function IdentityLoading() {
  return <LoadingSkeleton label="Carregando identidade…" variant="form" />;
}
