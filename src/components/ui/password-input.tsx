"use client";

/**
 * Campo de senha com mostrar/ocultar (auditoria etapa 3, frente C).
 * O botão é type="button" (nunca submete), alvo ≥44px, rótulo que
 * anuncia a ação e aria-pressed com o estado. A cor herda do rótulo
 * (currentColor) para funcionar nas portas claras e no Master escuro.
 * O valor nunca é registrado nem exibido fora do próprio campo.
 */
import { useState, type InputHTMLAttributes } from "react";
import { Input } from "@/components/ui/input";

export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  const { className, ...rest } = props;
  return (
    <span className="relative block min-w-0">
      <Input
        {...rest}
        type={visible ? "text" : "password"}
        className={`pr-14 ${className ?? ""}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
        aria-pressed={visible}
        className="absolute right-1 top-1/2 flex h-11 min-h-11 w-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-[10px] opacity-70 transition hover:opacity-100 active:scale-95"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-6 w-6 fill-none stroke-current"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="m4 4 16 16" />}
        </svg>
      </button>
    </span>
  );
}
