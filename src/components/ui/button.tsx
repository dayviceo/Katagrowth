"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useFormStatus } from "react-dom";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  /** Texto enquanto a ação do formulário está em andamento. */
  pendingLabel?: ReactNode;
};

/**
 * Botao reutilizavel do sistema de design. Alvo de toque >= 44px.
 * Regra do projeto: nenhum botao sem funcao real ligada.
 *
 * Sprint 2 Confianca P1 (Parte B): botao de envio dentro de um
 * <form action={...}> mostra estado pendente sozinho (spinner,
 * aria-busy e disabled = anti clique-duplo) via useFormStatus, sem
 * cada tela precisar refatorar. Fora de formulario, ou com
 * type="button", o comportamento e o de sempre; disabled explicito
 * continua valendo.
 */
export function Button({ variant = "primary", className = "", pendingLabel, children, disabled, type, ...props }: Props) {
  const { pending } = useFormStatus();
  const isSubmit = (type ?? "submit") === "submit";
  const isPending = pending && isSubmit;
  const base =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-center text-sm font-bold leading-snug transition-colors active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60";
  const style =
    variant === "primary"
      ? "bg-brand-600 text-white hover:bg-brand-700"
      : variant === "danger"
        ? "bg-red-700 text-white hover:bg-red-800"
        : variant === "ghost"
          ? "text-ink-800 hover:bg-cream-100"
          : "border border-ink-300 bg-white text-ink-900 hover:bg-cream-100";
  return (
    <button
      type={type}
      disabled={disabled || isPending}
      aria-busy={isPending || undefined}
      data-pending={isPending || undefined}
      className={`${base} ${style} ${className}`}
      {...props}
    >
      {isPending && (
        <span
          aria-hidden="true"
          className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {isPending && pendingLabel ? pendingLabel : children}
      {isPending && !pendingLabel && <span className="sr-only">Processando…</span>}
    </button>
  );
}
