"use client";

/** Rede de seguranca geral (P0-2): qualquer tela que falhar mostra
 * recuperacao em pt-BR em vez da tela padrao do Next. */
import { ErrorScreen } from "@/components/ErrorScreen";

export default function RootError({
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
      title="Algo não carregou"
      description="Tivemos um problema para mostrar esta tela. Tente de novo — se continuar, volte e tente mais tarde."
    />
  );
}
