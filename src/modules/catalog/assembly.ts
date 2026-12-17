/**
 * catalog - montagem passo a passo do produto (Etapa 2, v0.29.0).
 *
 * Referencia do dono: infografico de receita (foto do prato +
 * ingredientes + preparo numerado). Cada etapa tem titulo curto
 * ("1o base", "2o proteina", "3o molhos", "4o finalizacao") e
 * instrucao curta opcional (molhos, acompanhamentos...). A ordem da
 * lista E a ordem de montagem (sort_order = posicao); a Etapa 3
 * (KDS da cozinha) le product_assembly_steps nessa ordem.
 *
 * Modulo PURO (sem Supabase, sem server-only): o editor no navegador
 * e as server actions usam as mesmas regras, e os testes exercitam
 * parse/reordenacao sem banco.
 */

export const ASSEMBLY_MAX_STEPS = 20;
export const ASSEMBLY_TITLE_MAX = 80;
export const ASSEMBLY_INSTRUCTION_MAX = 300;

/** Etapa como o formulario envia (id presente = etapa ja salva). */
export interface AssemblyStepInput {
  id: string | null;
  title: string;
  instruction: string | null;
}

export type AssemblyParseResult =
  | { ok: true; steps: AssemblyStepInput[] }
  | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Le as etapas do formulario (campos repetidos assembly_id /
 * assembly_title / assembly_instruction, na ordem exibida).
 * Linhas totalmente vazias sao descartadas (o editor pode deixar uma
 * linha em branco no fim); instrucao sem titulo e erro com a posicao,
 * nunca descarte silencioso do que a pessoa digitou.
 */
export function parseAssemblySteps(
  ids: string[],
  titles: string[],
  instructions: string[],
): AssemblyParseResult {
  const steps: AssemblyStepInput[] = [];
  const rows = Math.max(ids.length, titles.length, instructions.length);
  for (let i = 0; i < rows; i++) {
    const title = (titles[i] ?? "").trim();
    const instruction = (instructions[i] ?? "").trim();
    if (!title && !instruction) continue;
    if (!title) {
      return {
        ok: false,
        error: `A etapa ${steps.length + 1} da montagem tem instrução, mas falta o título (ex.: "3º molhos").`,
      };
    }
    if (title.length > ASSEMBLY_TITLE_MAX) {
      return {
        ok: false,
        error: `O título da etapa ${steps.length + 1} da montagem pode ter no máximo ${ASSEMBLY_TITLE_MAX} caracteres.`,
      };
    }
    if (instruction.length > ASSEMBLY_INSTRUCTION_MAX) {
      return {
        ok: false,
        error: `A instrução da etapa ${steps.length + 1} da montagem pode ter no máximo ${ASSEMBLY_INSTRUCTION_MAX} caracteres.`,
      };
    }
    const rawId = (ids[i] ?? "").trim();
    steps.push({
      id: UUID_RE.test(rawId) ? rawId : null,
      title,
      instruction: instruction || null,
    });
  }
  if (steps.length > ASSEMBLY_MAX_STEPS) {
    return {
      ok: false,
      error: `A montagem pode ter no máximo ${ASSEMBLY_MAX_STEPS} etapas. Junte etapas parecidas numa só.`,
    };
  }
  // Id repetido (formulario adulterado/duplicado): a segunda ocorrencia
  // vira etapa nova, nunca sobrescreve a primeira em silencio.
  const seen = new Set<string>();
  for (const step of steps) {
    if (step.id && seen.has(step.id)) step.id = null;
    if (step.id) seen.add(step.id);
  }
  return { ok: true, steps };
}

/** Move uma etapa uma posicao para cima (-1) ou para baixo (+1). */
export function moveAssemblyStep<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

/** Exemplos de titulo por posicao (placeholder do editor, nao dado). */
export const ASSEMBLY_TITLE_EXAMPLES = [
  "Ex.: 1º base",
  "Ex.: 2º proteína",
  "Ex.: 3º molhos",
  "Ex.: 4º finalização",
] as const;

export function assemblyTitleExample(index: number): string {
  return ASSEMBLY_TITLE_EXAMPLES[index] ?? `Ex.: ${index + 1}º etapa`;
}
