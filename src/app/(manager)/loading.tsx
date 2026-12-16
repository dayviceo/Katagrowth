import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento do painel: esqueleto discreto com o que está vindo. */
export default function ManagerLoading() {
  return <LoadingSkeleton label="Carregando painel…" variant="cards" />;
}
