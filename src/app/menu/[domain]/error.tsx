"use client";

/** Erro no cardapio do cliente (P0-2): tentar de novo ou voltar ao
 * cardapio deste restaurante (caminho deduzido da tela atual). */
import { ErrorScreen } from "@/components/ErrorScreen";

export default function MenuError({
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
      title="O cardápio não carregou"
      description="Tente de novo em alguns instantes. Se continuar, volte ao cardápio e tente outra vez."
    />
  );
}
