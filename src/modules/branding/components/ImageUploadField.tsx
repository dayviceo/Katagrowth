"use client";

import { useState } from "react";

/**
 * Escolha de imagem sem o input nativo feio/truncado do navegador
 * ("Nenhum arquivo escolhido" cortado no celular, 2026-12-16).
 *
 * Como funciona: o <input type="file"> real cobre a área do botão
 * (absolute inset-0, opacity-0) — o toque abre o seletor do aparelho
 * e a validação do navegador (required) ancora nessa área visível.
 * Sem JavaScript o envio continua funcionando igual (name="file",
 * form action e validação do servidor intactos); o JS só mostra o
 * nome do arquivo escolhido, inteiro, sem truncar.
 */
export function ImageUploadField({
  id,
  ariaLabel,
  disabled = false,
  required = true,
}: {
  id: string;
  /** Ex.: "Escolher imagem da logo". */
  ariaLabel: string;
  disabled?: boolean;
  /** false = foto opcional no mesmo formulario (Etapa 2). */
  required?: boolean;
}) {
  const [fileName, setFileName] = useState("");

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="relative min-w-0">
        <input
          id={id}
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
          onChange={(event) => setFileName(event.target.files?.[0]?.name ?? "")}
          className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-5 py-2.5 text-center text-sm font-bold leading-snug text-[var(--kg-text)] transition-colors peer-hover:bg-[var(--kg-surface-2)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--kg-primary)] peer-focus-visible:ring-offset-2 peer-disabled:opacity-60"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="9" cy="9" r="2" />
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
          </svg>
          Escolher imagem
        </span>
      </div>
      <p aria-live="polite" className="min-w-0 break-all text-sm leading-relaxed text-[var(--kg-muted)]">
        {fileName ? (
          <>
            Imagem escolhida: <strong className="font-semibold text-[var(--kg-text)]">{fileName}</strong>
          </>
        ) : (
          required
            ? "Nenhuma imagem escolhida ainda."
            : "Nenhuma imagem escolhida ainda (opcional)."
        )}
      </p>
    </div>
  );
}
