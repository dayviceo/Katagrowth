"use client";

/** Erro no acompanhamento do pedido (P0-2 + auditoria comercial
 * 2026-12-16 P1-10): nunca beco sem saída — "Tentar de novo" (reset)
 * e voltar ao cardápio salvo neste aparelho, com a mesa/QR que ele
 * tinha (início, se não houver cardápio salvo). */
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
      description="Seu pedido não foi perdido — foi esta tela que não carregou. Tente de novo para ver o acompanhamento; se continuar, volte ao cardápio (ou ao início) e tente mais tarde."
      savedMenuBack
    />
  );
}
