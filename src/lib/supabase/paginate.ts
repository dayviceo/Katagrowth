/**
 * paginate - leitura EXAUSTIVA sem teto arbitrário (P0 2026-12-17).
 * O PostgREST devolve no máximo ~1.000 linhas por resposta; um
 * `.limit(2000)` único NÃO soma tudo — ele trunca em silêncio.
 * Aqui buscamos página a página com `.range()` até a página vir
 * incompleta: o total é a soma de TODAS as linhas do filtro.
 * Sem teto de linhas: se o volume crescer, cresce o tempo da
 * consulta, nunca um número menor que o real sem aviso.
 */
export const PAGE_SIZE = 1000;

export interface PageResult<T> {
  data: T[] | null;
  error: { message: string } | null;
}

/**
 * Executa `fetchPage(from, to)` repetidamente até esgotar.
 * Lança no primeiro erro (nunca devolve soma parcial como se fosse
 * total). Ordenação estável é responsabilidade da consulta.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize: number = PAGE_SIZE,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < pageSize) return all;
  }
}

/** Divide ids em lotes para `.in(...)` sem estourar a URL do PostgREST. */
export function chunkIds<T>(ids: T[], size = 200): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < ids.length; i += size) chunks.push(ids.slice(i, i + size));
  return chunks;
}
