"use client";

/**
 * Novo grupo de adicionais com validacao imediata no cliente
 * (mínimo <= máximo) — o servidor válida de novo com a mesma regra.
 */
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createAddonGroupAction } from "@/app/(manager)/manager/addons/actions";

export function AddonGroupForm({ savedToken }: { savedToken?: string }) {
  const [min, setMin] = useState(0);
  const [max, setMax] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const previousToken = useRef(savedToken);

  // Sucesso (token novo): limpa o formulario. Erro preserva o token: não limpa.
  useEffect(() => {
    if (savedToken && savedToken !== previousToken.current) {
      formRef.current?.reset();
      setMin(0);
      setMax(3);
      setError(null);
    }
    previousToken.current = savedToken;
  }, [savedToken]);

  return (
    <form
      ref={formRef}
      action={createAddonGroupAction}
      className="mt-3 flex flex-col gap-3"
      onSubmit={(e) => {
        if (min > max) {
          e.preventDefault();
          setError(
            `O mínimo (${min}) não pode ser maior que o máximo (${max}). Para adicionais opcionais use mínimo 0; para escolha única obrigatória, mínimo 1 e máximo 1.`,
          );
        } else {
          setError(null);
        }
      }}
    >
      <input type="hidden" name="_saved" value={savedToken ?? ""} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="kg-label min-w-0 flex-1 basis-56">
          Nome do grupo
          <Input name="name" required maxLength={80} placeholder="Ex.: Adicionais do lanche" className="w-full" />
        </label>
        <label className="kg-label w-28">
          Mín. escolhas
          <Input
            name="min_choices" type="number" min={0} max={50} className="w-full"
            value={min} onChange={(e) => setMin(Number(e.target.value) || 0)}
          />
        </label>
        <label className="kg-label w-28">
          Máx. escolhas
          <Input
            name="max_choices" type="number" min={1} max={50} className="w-full"
            value={max} onChange={(e) => setMax(Number(e.target.value) || 1)}
          />
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_required" /> Obrigatório
        </label>
        <Button type="submit" className="w-full sm:w-auto">Criar grupo</Button>
      </div>
      <p className="text-sm leading-relaxed text-[var(--kg-muted)]">
        Mínimo 0 = cliente pode não escolher nenhum. Mínimo 1 + obrigatório = precisa escolher para pedir.
      </p>
      {error && <p className="text-base font-semibold text-[var(--kg-status-late-fg)]" role="alert">{error}</p>}
    </form>
  );
}
