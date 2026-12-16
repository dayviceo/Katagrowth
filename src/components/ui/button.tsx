import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
};
/** Botao reutilizavel do sistema de design. Alvo de toque >= 44px.
 *  Regra do projeto: nenhum botao sem funcao real ligada. */
export function Button({ variant = "primary", className = "", ...props }: Props) {
  const base =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition-all active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";
  const style =
    variant === "primary"
      ? "bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-glow hover:from-brand-400 hover:to-brand-600"
      : variant === "danger"
        ? "bg-red-600 text-white shadow-soft hover:bg-red-500"
        : variant === "ghost"
          ? "text-ink-700 hover:bg-ink-50"
          : "border border-ink-200 bg-white text-ink-900 shadow-soft hover:border-brand-300 hover:text-brand-700";
  return <button className={`${base} ${style} ${className}`} {...props} />;
}
