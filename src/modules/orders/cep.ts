/**
 * orders - CEP + ViaCEP (checkout delivery).
 * Funções puras e testáveis: máscara, validação, parse da resposta do
 * ViaCEP, composição do endereço e a busca em si (fetch injetável).
 * Sem DOM, sem Next, sem banco.
 *
 * Regras de produto:
 * - CEP é conveniência, nunca trava o pedido: qualquer falha (não
 *   encontrado, rede, timeout) cai para preenchimento manual.
 * - O endereço composto vai para o campo `address` existente; servidor
 *   e pedido não mudam (CEP não é enviado ao servidor, só fica salvo
 *   no aparelho junto do perfil/rascunho).
 * - Nunca apagar o que o cliente digitou: a busca só preenche o
 *   endereço se ele estiver vazio ou se o conteúdo atual for exatamente
 *   o que a busca anterior preencheu (ver `shouldFillAddress`). Se o
 *   cliente editou manualmente, o texto dele vence sempre.
 */

export interface ViaCepAddress {
  street: string;
  district: string;
  city: string;
  uf: string;
}

/** Resultado tipado da busca: `fetchCep` nunca lança. */
export type CepLookupResult =
  | { status: "found"; address: ViaCepAddress }
  | { status: "not-found" }
  | { status: "invalid" }
  | { status: "network-error" }
  | { status: "timeout" };

/** Só os dígitos do CEP, no máximo 8. */
export function cepDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 8);
}

/** Máscara 00000-000 (parcial enquanto digita: "0131", "01310-1"...). */
export function formatCep(value: string): string {
  const d = cepDigits(value);
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`;
}

/** Válido para buscar = exatamente 8 dígitos. Menos que isso não busca. */
export function isValidCep(value: string): boolean {
  return cepDigits(value).length === 8;
}

const cleanField = (v: unknown): string | null =>
  v === undefined || v === null ? "" : typeof v === "string" ? v.trim() : null;

/**
 * Parse defensivo da resposta do ViaCEP.
 * Retorna null para {erro:true} (CEP inexistente), resposta malformada
 * ou sem cidade/UF. Rua/bairro podem vir vazios em CEP único de cidade
 * pequena — isso é válido, o cliente completa manualmente.
 */
export function parseViaCepResponse(data: unknown): ViaCepAddress | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const raw = data as Record<string, unknown>;
  if (raw.erro === true || raw.erro === "true") return null;
  const street = cleanField(raw.logradouro);
  const district = cleanField(raw.bairro);
  const city = cleanField(raw.localidade);
  const uf = cleanField(raw.uf);
  if (street === null || district === null || city === null || uf === null) return null;
  if (!city || !uf) return null;
  return { street, district, city, uf: uf.toUpperCase() };
}

/**
 * Compõe o campo de endereço existente deixando o lugar do número:
 * "Rua X, nº , Bairro, Cidade/UF" (cursor vai logo após "nº ").
 * Sem rua (CEP de cidade): "Bairro, Cidade/UF" ou só "Cidade/UF".
 */
export function composeAddress(address: ViaCepAddress): string {
  const cityUf = `${address.city}/${address.uf}`;
  const tail = [address.district, cityUf].filter(Boolean).join(", ");
  if (!address.street) return tail;
  return `${address.street}, nº , ${tail}`;
}

/** Posição do cursor para digitar o número, ou -1 se não há "nº ". */
export function addressNumberIndex(composed: string): number {
  const i = composed.indexOf("nº ");
  return i === -1 ? -1 : i + "nº ".length;
}

/**
 * Regra de não-sobrescrita: só preenche se o endereço estiver vazio ou
 * se for exatamente o texto que a busca anterior colocou ali. Qualquer
 * edição manual do cliente protege o campo das buscas seguintes
 * (apagar tudo libera o preenchimento de novo).
 */
export function shouldFillAddress(currentAddress: string, lastAutoFilled: string | null): boolean {
  return currentAddress.trim() === "" || (lastAutoFilled !== null && currentAddress === lastAutoFilled);
}

/** Assinatura mínima do fetch, para injetar fake em teste. */
export type CepFetchFn = (
  url: string,
  init: { signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export const VIACEP_TIMEOUT_MS = 6000;

export function viaCepUrl(cep: string): string {
  return `https://viacep.com.br/ws/${cepDigits(cep)}/json/`;
}

/**
 * Busca o CEP no ViaCEP. Nunca lança: CEP incompleto retorna
 * "invalid" sem chamar a rede; {erro:true} vira "not-found"; falha de
 * rede/HTTP/resposta ilegível vira "network-error"; estouro do
 * timeout (padrão ~6s, via AbortController) vira "timeout".
 */
export async function fetchCep(
  cep: string,
  options?: { fetchFn?: CepFetchFn; timeoutMs?: number },
): Promise<CepLookupResult> {
  if (!isValidCep(cep)) return { status: "invalid" };
  const fetchFn: CepFetchFn = options?.fetchFn ?? ((url, init) => fetch(url, init));
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options?.timeoutMs ?? VIACEP_TIMEOUT_MS);
  try {
    const res = await fetchFn(viaCepUrl(cep), { signal: controller.signal });
    if (!res.ok) {
      // ViaCEP responde 400 para formato inválido; o resto é falha dele/rede.
      return res.status === 400 ? { status: "invalid" } : { status: "network-error" };
    }
    const data: unknown = await res.json();
    const raw = data as Record<string, unknown> | null;
    if (raw && typeof raw === "object" && (raw.erro === true || raw.erro === "true")) {
      return { status: "not-found" };
    }
    const address = parseViaCepResponse(data);
    return address ? { status: "found", address } : { status: "network-error" };
  } catch {
    return timedOut ? { status: "timeout" } : { status: "network-error" };
  } finally {
    clearTimeout(timer);
  }
}
