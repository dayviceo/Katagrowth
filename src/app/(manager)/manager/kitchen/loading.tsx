import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento da Cozinha seguindo o tema (sem flash preto no claro). */
export default function KitchenLoading() {
  return <LoadingSkeleton label="Carregando cozinha…" variant="kitchen" />;
}
