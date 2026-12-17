"use client";

/** Erro dentro do painel (P0-2): recupera o trecho sem expulsar a
 * pessoa da operação; voltar leva ao painel. */
import { ErrorScreen } from "@/components/ErrorScreen";

export default function ManagerError({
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
      title="Esta tela do painel não carregou"
      description="Seus dados continuam guardados. Tente de novo — se continuar, volte ao painel e abra a tela outra vez."
      backHref="/manager"
      backLabel="Voltar ao painel"
    />
  );
}
