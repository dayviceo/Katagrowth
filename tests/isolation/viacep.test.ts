import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  addressNumberIndex,
  cepDigits,
  composeAddress,
  fetchCep,
  formatCep,
  isValidCep,
  parseViaCepResponse,
  shouldFillAddress,
  viaCepUrl,
  type CepFetchFn,
} from "@/modules/orders/cep";
import {
  parseCheckoutDraft,
  parseCustomerProfile,
  serializeCustomerProfile,
} from "@/modules/orders/customer";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const VIACEP_OK = {
  cep: "89010-000",
  logradouro: "Rua XV de Novembro",
  complemento: "",
  bairro: "Centro",
  localidade: "Blumenau",
  uf: "SC",
  ibge: "4202404",
};

const okFetch =
  (data: unknown): CepFetchFn =>
  async () => ({ ok: true, status: 200, json: async () => data });

describe("VIACEP - máscara e validação", () => {
  it("máscara 00000-000 progressiva, ignora letras e corta em 8 dígitos", () => {
    expect(formatCep("")).toBe("");
    expect(formatCep("8")).toBe("8");
    expect(formatCep("89010")).toBe("89010");
    expect(formatCep("890100")).toBe("89010-0");
    expect(formatCep("89010000")).toBe("89010-000");
    expect(formatCep("89010-000")).toBe("89010-000");
    expect(formatCep("cep 89010 000 extra 999")).toBe("89010-000");
    expect(cepDigits("89010-000")).toBe("89010000");
  });

  it("válido só com 8 dígitos; incompleto é inválido", () => {
    expect(isValidCep("89010-000")).toBe(true);
    expect(isValidCep("89010000")).toBe(true);
    expect(isValidCep("89010-00")).toBe(false);
    expect(isValidCep("")).toBe(false);
    expect(isValidCep("abcdefgh")).toBe(false);
  });
});

describe("VIACEP - parse da resposta", () => {
  it("resposta ok vira {street, district, city, uf}", () => {
    expect(parseViaCepResponse(VIACEP_OK)).toEqual({
      street: "Rua XV de Novembro",
      district: "Centro",
      city: "Blumenau",
      uf: "SC",
    });
  });

  it("{erro:true} e {erro:'true'} retornam null", () => {
    expect(parseViaCepResponse({ erro: true })).toBeNull();
    expect(parseViaCepResponse({ erro: "true" })).toBeNull();
  });

  it("malformada retorna null; rua/bairro vazios (CEP de cidade) são válidos", () => {
    expect(parseViaCepResponse(null)).toBeNull();
    expect(parseViaCepResponse("texto")).toBeNull();
    expect(parseViaCepResponse([])).toBeNull();
    expect(parseViaCepResponse({})).toBeNull();
    expect(parseViaCepResponse({ localidade: "Blumenau" })).toBeNull();
    expect(parseViaCepResponse({ ...VIACEP_OK, logradouro: 123 })).toBeNull();
    expect(
      parseViaCepResponse({ logradouro: "", bairro: "", localidade: "Gaspar", uf: "sc" }),
    ).toEqual({ street: "", district: "", city: "Gaspar", uf: "SC" });
  });

  it("composeAddress deixa o lugar do número e o cursor cai nele", () => {
    const composed = composeAddress({
      street: "Rua XV de Novembro",
      district: "Centro",
      city: "Blumenau",
      uf: "SC",
    });
    expect(composed).toBe("Rua XV de Novembro, nº , Centro, Blumenau/SC");
    expect(composed.slice(addressNumberIndex(composed))).toBe(", Centro, Blumenau/SC");
    expect(composeAddress({ street: "", district: "Centro", city: "Gaspar", uf: "SC" })).toBe(
      "Centro, Gaspar/SC",
    );
    expect(composeAddress({ street: "", district: "", city: "Gaspar", uf: "SC" })).toBe("Gaspar/SC");
    expect(addressNumberIndex("Centro, Gaspar/SC")).toBe(-1);
  });

  it("regra de não-sobrescrita: vazio ou igual ao auto-preenchido preenche; edição manual protege", () => {
    const auto = "Rua XV de Novembro, nº , Centro, Blumenau/SC";
    expect(shouldFillAddress("", null)).toBe(true);
    expect(shouldFillAddress("   ", null)).toBe(true);
    expect(shouldFillAddress(auto, auto)).toBe(true);
    expect(shouldFillAddress("Rua XV de Novembro, nº 123, Centro, Blumenau/SC", auto)).toBe(false);
    expect(shouldFillAddress("Rua que eu digitei, 10", null)).toBe(false);
  });
});

describe("VIACEP - fetchCep (fetch injetável, nunca lança)", () => {
  it("ok: busca na URL do ViaCEP e retorna found", async () => {
    const fetchFn = vi.fn(okFetch(VIACEP_OK));
    const result = await fetchCep("89010-000", { fetchFn });
    expect(fetchFn).toHaveBeenCalledWith(
      "https://viacep.com.br/ws/89010000/json/",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(viaCepUrl("89010-000")).toBe("https://viacep.com.br/ws/89010000/json/");
    expect(result).toEqual({
      status: "found",
      address: { street: "Rua XV de Novembro", district: "Centro", city: "Blumenau", uf: "SC" },
    });
  });

  it("CEP incompleto retorna invalid sem chamar a rede", async () => {
    const fetchFn = vi.fn(okFetch(VIACEP_OK));
    expect(await fetchCep("89010-00", { fetchFn })).toEqual({ status: "invalid" });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("{erro:true} vira not-found; HTTP 400 vira invalid; HTTP 500 vira network-error", async () => {
    expect(await fetchCep("99999999", { fetchFn: okFetch({ erro: true }) })).toEqual({
      status: "not-found",
    });
    const http = (status: number): CepFetchFn => async () => ({
      ok: false,
      status,
      json: async () => ({}),
    });
    expect(await fetchCep("89010000", { fetchFn: http(400) })).toEqual({ status: "invalid" });
    expect(await fetchCep("89010000", { fetchFn: http(500) })).toEqual({ status: "network-error" });
  });

  it("erro de rede e JSON ilegível viram network-error, sem lançar", async () => {
    const down: CepFetchFn = async () => {
      throw new Error("sem conexão");
    };
    expect(await fetchCep("89010000", { fetchFn: down })).toEqual({ status: "network-error" });
    const badJson: CepFetchFn = async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("não é json");
      },
    });
    expect(await fetchCep("89010000", { fetchFn: badJson })).toEqual({ status: "network-error" });
    expect(await fetchCep("89010000", { fetchFn: okFetch({ qualquer: "coisa" }) })).toEqual({
      status: "network-error",
    });
  });

  it("timeout aborta e retorna timeout, sem lançar", async () => {
    const hangs: CepFetchFn = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(new Error("aborted")));
      });
    expect(await fetchCep("89010000", { fetchFn: hangs, timeoutMs: 10 })).toEqual({
      status: "timeout",
    });
  });
});

describe("VIACEP - perfil salvo e rascunho com/sem CEP (retrocompatível)", () => {
  it("perfil com CEP: serialize formata e parse devolve", () => {
    const raw = serializeCustomerProfile({
      name: "DayVi",
      phone: "(47) 99999-1234",
      cep: "89010000",
      address: "Rua XV de Novembro, nº 10, Centro, Blumenau/SC",
      reference: "",
    });
    expect(JSON.parse(raw).cep).toBe("89010-000");
    expect(parseCustomerProfile(raw)?.cep).toBe("89010-000");
  });

  it("perfil antigo sem CEP continua válido e serializa como antes", () => {
    const old = JSON.stringify({ name: "DayVi", phone: "", address: "Rua A, 10", reference: "" });
    const profile = parseCustomerProfile(old);
    expect(profile?.address).toBe("Rua A, 10");
    expect(profile?.cep).toBeUndefined();
    const raw = serializeCustomerProfile({ name: "DayVi", phone: "", address: "Rua A, 10", reference: "" });
    expect("cep" in JSON.parse(raw)).toBe(false);
    expect(parseCustomerProfile(raw)).toEqual({
      name: "DayVi",
      phone: "",
      address: "Rua A, 10",
      reference: "",
    });
  });

  it("rascunho com CEP preserva; rascunho antigo sem CEP parseia com cep vazio", () => {
    const withCep = parseCheckoutDraft(
      JSON.stringify({ fulfillment: "delivery", cep: "89010000", address: "Rua A", idempotencyKey: "chave-123456" }),
    );
    expect(withCep?.cep).toBe("89010-000");
    const withoutCep = parseCheckoutDraft(
      JSON.stringify({ fulfillment: "delivery", address: "Rua A", idempotencyKey: "chave-123456" }),
    );
    expect(withoutCep?.cep).toBe("");
    expect(withoutCep?.address).toBe("Rua A");
  });
});

describe("VIACEP - checkout usa a busca sem mudar o pedido", () => {
  it("campo CEP vem antes do endereço e mensagens cobrem os estados", () => {
    const cart = read("src/modules/orders/components/OrderCart.tsx");
    expect(cart.indexOf("CEP\n")).toBeGreaterThan(-1);
    expect(cart.indexOf("CEP\n")).toBeLessThan(cart.indexOf("Endereço completo"));
    expect(cart).toContain("fetchCep");
    expect(cart).toContain("formatCep");
    expect(cart).toContain("shouldFillAddress");
    expect(cart).toContain("Buscando endereço pelo CEP");
    expect(cart).toContain("CEP não encontrado");
    expect(cart).toContain("CEP incompleto");
    expect(cart).toContain("preencha o endereço manualmente");
    // CEP não vai ao servidor: pedido segue só com deliveryAddress.
    expect(cart).not.toContain("deliveryCep");
    expect(cart).toContain("deliveryAddress: fulfillment === \"delivery\" ? address.trim() : null");
  });
});
