"use client";

/**
 * Ultima rede de seguranca (P0-2): substitui até o layout raiz,
 * por isso define html/body proprios e importa o CSS global.
 * So aparece se a falha for na estrutura basica da página.
 */
import "./globals.css";
import { ErrorScreen } from "@/components/ErrorScreen";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-[var(--kg-bg)] text-base text-[var(--kg-text)] antialiased">
        <ErrorScreen
          error={error}
          reset={reset}
          title="Algo não carregou"
          description="Tivemos um problema para mostrar esta tela. Tente de novo — se continuar, volte ao início e tente mais tarde."
          backHref="/"
          backLabel="Voltar ao início"
        />
      </body>
    </html>
  );
}
