"use client";

/**
 * Editor da montagem passo a passo (Etapa 2): etapas numeradas,
 * ordenaveis (subir/descer), editaveis e removiveis, dentro do
 * formulario de criacao/edicao do produto. Referencia: infografico
 * de receita (preparo numerado).
 *
 * Sem JavaScript os campos continuam no formulario (o servidor le
 * assembly_id/title/instruction na ordem); o JS so adiciona/remover/
 * reordenar linhas. Alvos de toque >= 44px, tokens --kg-* (AA nos
 * dois temas), mobile-first.
 */
import { useState } from "react";
import {
  ASSEMBLY_INSTRUCTION_MAX,
  ASSEMBLY_MAX_STEPS,
  ASSEMBLY_TITLE_MAX,
  assemblyTitleExample,
  moveAssemblyStep,
} from "@/modules/catalog/assembly";

export interface AssemblyEditorStep {
  id: string | null;
  title: string;
  instruction: string | null;
}

interface Row extends AssemblyEditorStep {
  key: string;
}

let rowSeq = 0;
function toRow(step: AssemblyEditorStep): Row {
  rowSeq += 1;
  return { ...step, key: step.id ?? `nova-${rowSeq}` };
}

export function AssemblyStepsEditor({
  initialSteps,
}: {
  initialSteps: AssemblyEditorStep[];
}) {
  const [rows, setRows] = useState<Row[]>(() => initialSteps.map(toRow));

  function patch(index: number, changes: Partial<AssemblyEditorStep>) {
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, ...changes } : row)),
    );
  }

  return (
    <fieldset className="min-w-0 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] p-3 sm:p-4">
      <legend className="px-1 text-base font-bold text-[var(--kg-text)]">
        Montagem passo a passo
      </legend>
      {/* Marca que o editor veio no formulario: sem ela (ex.: montagem
          nao carregou), o servidor NAO mexe nas etapas salvas. */}
      <input type="hidden" name="assembly_present" value="1" />
      <p className="text-sm leading-relaxed text-[var(--kg-muted)]">
        Como a cozinha monta este prato, na ordem: base, proteína, molhos,
        acompanhamentos, finalização. Opcional — mas é o que a tela da cozinha
        vai mostrar depois. Linhas vazias são ignoradas ao salvar.
      </p>

      {rows.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-3 py-3 text-base text-[var(--kg-muted)]">
          Nenhuma etapa ainda. Adicione a primeira abaixo — ex.: “1º base”,
          “2º proteína”, “3º molhos”.
        </p>
      ) : (
        <ol className="mt-3 flex flex-col gap-2">
          {rows.map((row, index) => (
            <li
              key={row.key}
              className="flex min-w-0 gap-2 rounded-xl border border-[var(--kg-border)] bg-[var(--kg-surface)] p-2.5"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary)] text-sm font-extrabold text-[var(--kg-on-primary)]"
              >
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <input type="hidden" name="assembly_id" value={row.id ?? ""} />
                <label className="kg-label min-w-0">
                  Título da etapa {index + 1}
                  <input
                    name="assembly_title"
                    value={row.title}
                    onChange={(e) => patch(index, { title: e.target.value })}
                    maxLength={ASSEMBLY_TITLE_MAX}
                    placeholder={assemblyTitleExample(index)}
                    className="kg-input w-full"
                  />
                </label>
                <label className="kg-label min-w-0">
                  Instrução curta (opcional)
                  <input
                    name="assembly_instruction"
                    value={row.instruction ?? ""}
                    onChange={(e) => patch(index, { instruction: e.target.value })}
                    maxLength={ASSEMBLY_INSTRUCTION_MAX}
                    placeholder="Ex.: maionese da casa + barbecue, sem cebola crua"
                    className="kg-input w-full"
                  />
                </label>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <button
                  type="button"
                  aria-label={`Subir etapa ${index + 1}`}
                  disabled={index === 0}
                  onClick={() => setRows((c) => moveAssemblyStep(c, index, -1))}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] text-lg font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)] disabled:pointer-events-none disabled:opacity-40"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Descer etapa ${index + 1}`}
                  disabled={index === rows.length - 1}
                  onClick={() => setRows((c) => moveAssemblyStep(c, index, 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] text-lg font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)] disabled:pointer-events-none disabled:opacity-40"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Remover etapa ${index + 1}`}
                  onClick={() => setRows((c) => c.filter((_, i) => i !== index))}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] text-lg font-bold text-[var(--kg-danger)] transition-colors hover:bg-[var(--kg-surface-2)]"
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <button
        type="button"
        disabled={rows.length >= ASSEMBLY_MAX_STEPS}
        onClick={() =>
          setRows((c) => [...c, toRow({ id: null, title: "", instruction: null })])
        }
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-5 py-2.5 text-sm font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)] disabled:pointer-events-none disabled:opacity-50 sm:w-auto"
      >
        {rows.length >= ASSEMBLY_MAX_STEPS
          ? `Limite de ${ASSEMBLY_MAX_STEPS} etapas`
          : "+ Adicionar etapa"}
      </button>
    </fieldset>
  );
}
