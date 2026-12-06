import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" };
/** Botao reutilizavel. Regra do prompt: nao criar botoes sem funcao real -
 *  este componente so e usado quando ha uma acao real ligada (Fases 3+). */
export function Button({ variant = "primary", className = "", ...props }: Props) {
  const base = "inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50";
  const style = variant === "primary" ? "bg-neutral-900 text-white" : "border border-neutral-300 bg-white text-neutral-900";
  return <button className={`${base} ${style} ${className}`} {...props} />;
}
