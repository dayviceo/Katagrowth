import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function QrLoading() {
  return <LoadingSkeleton label="Carregando QR Codes…" variant="grid" />;
}
