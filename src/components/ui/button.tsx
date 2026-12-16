import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
};
/** Botao reutilizavel do sistema de design. Alvo de toque >= 44px.
 *  Regra do projeto: nenhum botao sem funcao real ligada. */
export function Button({ variant = "primary", className = "", ...props }: Props) {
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
  return <button className={`${base} ${style} ${className}`} {...props} />;
}
