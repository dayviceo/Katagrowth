"use client";

/** Erro no acompanhamento do pedido (P0-2): tentar de novo ou voltar
 * ao cardapio salvo neste aparelho (inicio, se nao houver). */
import { ErrorScreen } from "@/components/ErrorScreen";

export default function OrderTrackingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorScreen
      error={error}
      reset={reset}
      title="Não conseguimos mostrar seu pedido"
      description="Tente de novo para ver o acompanhamento. Se continuar, volte ao cardápio e tente mais tarde."
      savedMenuBack
    />
  );
}
