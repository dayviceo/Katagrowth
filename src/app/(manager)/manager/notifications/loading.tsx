import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function NotificationsLoading() {
  return <LoadingSkeleton label="Carregando avisos…" variant="list" />;
}
