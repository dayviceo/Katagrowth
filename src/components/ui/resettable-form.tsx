"use client";

/**
 * Formulario de criacao que LIMPA após salvar com sucesso, sem limpar
 * quando o servidor devolve erro de validacao.
 *
 * Como funciona: a server action redireciona de volta com um token novo
 * em ?saved=<token> a cada sucesso; quando o token muda, o form e
 * resetado (campos voltam ao padrão). Em erro, a action preserva o
 * token anterior (campo oculto _saved), então nada e apagado e o dono
 * corrige sem redigitar. Sem isso, a navegacao suave do Next mantinha
 * os valores enviados na tela, com risco de duplicar o lançamento.
 */
import { useEffect, useRef, type ReactNode } from "react";

export function ResettableForm({
  action,
  savedToken,
  className,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  savedToken?: string;
  className?: string;
  children: ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const previousToken = useRef(savedToken);

  useEffect(() => {
    if (savedToken && savedToken !== previousToken.current) {
      formRef.current?.reset();
    }
    previousToken.current = savedToken;
  }, [savedToken]);

  return (
    <form ref={formRef} action={action} className={className}>
      <input type="hidden" name="_saved" value={savedToken ?? ""} />
      {children}
    </form>
  );
}
