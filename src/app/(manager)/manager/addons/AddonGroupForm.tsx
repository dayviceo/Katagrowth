"use client";

/**
 * Novo grupo de adicionais com validacao imediata no cliente
 * (minimo <= maximo) — o servidor valida de novo com a mesma regra.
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

  // Sucesso (token novo): limpa o formulario. Erro preserva o token: nao limpa.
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
            `O minimo (${min}) nao pode ser maior que o maximo (${max}). Para adicionais opcionais use minimo 0; para escolha unica obrigatoria, minimo 1 e maximo 1.`,
          );
        } else {
          setError(null);
        }
      }}
    >
      <input type="hidden" name="_saved" value={savedToken ?? ""} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Nome do grupo
          <Input name="name" required maxLength={80} placeholder="Ex.: Adicionais do lanche" className="w-56" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Min. escolhas
          <Input
            name="min_choices" type="number" min={0} max={50} className="w-20"
            value={min} onChange={(e) => setMin(Number(e.target.value) || 0)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Max. escolhas
          <Input
            name="max_choices" type="number" min={1} max={50} className="w-20"
            value={max} onChange={(e) => setMax(Number(e.target.value) || 1)}
          />
        </label>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" name="is_required" /> Obrigatorio
        </label>
        <Button type="submit">Criar grupo</Button>
      </div>
      <p className="text-xs text-neutral-500">
        Minimo 0 = cliente pode nao escolher nenhum. Minimo 1 + obrigatorio = precisa escolher para pedir.
      </p>
      {error && <p className="text-sm font-medium text-red-700">{error}</p>}
    </form>
  );
}
