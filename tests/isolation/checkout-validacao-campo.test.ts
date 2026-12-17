import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  checkoutBlockingErrors,
  checkoutMissingLabels,
  firstCheckoutErrorField,
  validateCheckoutFields,
} from "@/modules/orders/customer";

/**
 * Sprint 2 Confiança P1 (Parte C) — checkout valida no campo.
 * Regra pura por modo + ligação no OrderCart (erro junto do campo no
 * onBlur/tentativa, foco no primeiro problema, botão comunica a falta).
 */

const root = path.resolve(__dirname, "../..");
const cart = readFileSync(
  path.join(root, "src/modules/orders/components/OrderCart.tsx"),
  "utf-8",
);

const deliveryOk = {
  fulfillment: "delivery" as const,
  name: "DayVi",
  phone: "(47) 99999-1369",
  cep: "89010-000",
  address: "Rua XV de Novembro, 100, Centro",
};

describe("checkout valida no campo — mesa", () => {
  it("mesa sem mesa escolhida bloqueia e é o primeiro problema", () => {
    const errors = validateCheckoutFields({
      fulfillment: "table",
      name: "",
      phone: "",
      address: "",
      tableChosen: false,
    });
    expect(errors.table).toMatch(/Escolha a mesa/);
    expect(checkoutBlockingErrors(errors)).toEqual({ table: errors.table });
    expect(firstCheckoutErrorField(errors)).toBe("table");
    expect(checkoutMissingLabels(errors)).toEqual(["escolher a mesa"]);
  });

  it("mesa escolhida (QR ou manual) passa sem nome/telefone/endereço", () => {
    expect(
      validateCheckoutFields({
        fulfillment: "table",
        name: "",
        phone: "",
        address: "",
        tableChosen: true,
      }),
    ).toEqual({});
  });
});

describe("checkout valida no campo — delivery", () => {
  it("sem nome, telefone e endereço: erro em cada campo, na ordem da tela", () => {
    const errors = validateCheckoutFields({
      fulfillment: "delivery",
      name: "",
      phone: "",
      cep: "",
      address: "",
    });
    expect(Object.keys(errors).sort()).toEqual(["address", "name", "phone"]);
    expect(firstCheckoutErrorField(errors)).toBe("name");
    expect(checkoutMissingLabels(errors)).toEqual([
      "seu nome",
      "telefone/WhatsApp válido",
      "endereço completo",
    ]);
    expect(Object.keys(checkoutBlockingErrors(errors)).sort()).toEqual([
      "address",
      "name",
      "phone",
    ]);
  });

  it("faltando e inválido têm mensagens diferentes (preencher x corrigir)", () => {
    const missing = validateCheckoutFields({ ...deliveryOk, name: "", phone: "", address: "" });
    const invalid = validateCheckoutFields({
      ...deliveryOk,
      name: "D",
      phone: "123",
      address: "Rua",
    });
    expect(missing.phone).toMatch(/Informe seu telefone/);
    expect(invalid.phone).toMatch(/Telefone inválido/);
    expect(missing.address).toMatch(/Informe o endereço/);
    expect(invalid.address).toMatch(/muito curto/);
    expect(invalid.name).toMatch(/muito curto/);
  });

  it("CEP incompleto avisa junto do campo mas não trava (endereço manual vale)", () => {
    const errors = validateCheckoutFields({ ...deliveryOk, cep: "8901" });
    expect(errors.cep).toMatch(/CEP incompleto: são 8 dígitos/);
    expect(checkoutBlockingErrors(errors)).toEqual({});
    expect(checkoutMissingLabels(errors)).toEqual([]);
    // Com endereço faltando também, o foco vai primeiro ao CEP
    // (completar o CEP preenche o endereço pelo ViaCEP).
    const both = validateCheckoutFields({ ...deliveryOk, cep: "8901", address: "" });
    expect(firstCheckoutErrorField(both)).toBe("cep");
    expect(Object.keys(checkoutBlockingErrors(both))).toEqual(["address"]);
  });

  it("CEP vazio com endereço manual e CEP válido passam", () => {
    expect(validateCheckoutFields({ ...deliveryOk, cep: "" })).toEqual({});
    expect(validateCheckoutFields(deliveryOk)).toEqual({});
  });
});

describe("checkout valida no campo — retirada", () => {
  it("exige nome; telefone vazio passa, inválido bloqueia; endereço/CEP ignorados", () => {
    expect(
      validateCheckoutFields({ fulfillment: "pickup", name: "", phone: "", address: "" }).name,
    ).toBeTruthy();
    expect(
      validateCheckoutFields({
        fulfillment: "pickup",
        name: "DayVi",
        phone: "",
        cep: "123",
        address: "",
      }),
    ).toEqual({});
    const invalid = validateCheckoutFields({
      fulfillment: "pickup",
      name: "DayVi",
      phone: "999",
      address: "",
    });
    expect(invalid.phone).toMatch(/Telefone inválido.*deixe em branco/);
    expect(checkoutMissingLabels(invalid)).toEqual(["telefone/WhatsApp válido"]);
  });

  it("válido nos três modos não gera erro nem falta", () => {
    for (const fields of [
      deliveryOk,
      { fulfillment: "pickup" as const, name: "DayVi", phone: "", address: "" },
      { fulfillment: "table" as const, name: "", phone: "", address: "", tableChosen: true },
    ]) {
      const errors = validateCheckoutFields(fields);
      expect(errors).toEqual({});
      expect(firstCheckoutErrorField(errors)).toBeNull();
      expect(checkoutMissingLabels(errors)).toEqual([]);
    }
  });
});

describe("checkout valida no campo — ligação no OrderCart", () => {
  it("erro junto de cada campo: mesa, nome, telefone, CEP e endereço", () => {
    for (const field of ["table", "name", "phone", "cep", "street", "number", "district"]) {
      expect(cart).toContain(`id="checkout-erro-${field}"`);
      expect(cart).toContain(`fieldError("${field}")`);
      expect(cart).toContain(`markTouched("${field}")`);
    }
    // onBlur em todos (sair do campo já mostra), aria ligando erro ao input
    expect(cart).toContain('onBlur={() => markTouched("table")}');
    expect(cart).toContain('onBlur={() => markTouched("cep")}');
    expect(cart).toContain("aria-invalid={!!fieldError(");
    expect(cart).toContain("aria-describedby={fieldError(");
  });

  it("tentativa de envio marca tudo tocado e foca/rola ao primeiro problema", () => {
    expect(cart).toContain(
      "setTouched({ table: true, name: true, phone: true, cep: true, address: true, street: true, number: true, district: true })",
    );
    expect(cart).toContain("firstCheckoutErrorField(liveErrors)");
    expect(cart).toContain('scrollIntoView({ behavior: "smooth", block: "center" })');
    expect(cart).toContain("focus({ preventScroll: true })");
    // CEP incompleto sozinho não impede o envio
    expect(cart).toContain("checkoutBlockingErrors(liveErrors)");
  });

  it("botão comunica o que falta e nunca fica morto sem explicação", () => {
    expect(cart).toContain("Para enviar, falta:");
    expect(cart).toContain('id="checkout-falta"');
    expect(cart).toContain("para o pedido mínimo");
    // Clicável para revelar erros/falta: só desabilita enviando ou fechado
    expect(cart).toContain("disabled={sending || !settings.accepting}");
    expect(cart).not.toContain("disabled={sending || belowMinimum");
  });

  it("preserva ViaCEP, rascunho, perfil salvo, idempotência e troca de modo", () => {
    expect(cart).toContain("fetchCep");
    expect(cart).toContain("shouldFillAddress");
    expect(cart).toContain("checkoutDraftStorageKey(tenantSlug)");
    expect(cart).toContain("CUSTOMER_PROFILE_KEY");
    expect(cart).toContain("idempotencyKey: idempotencyRef.current");
    expect(cart).toContain("setFulfillment(value)");
    // Erro derivado dos valores: corrigir apaga sem estado paralelo
    expect(cart).toContain("const liveErrors = validateCheckoutFields({");
    expect(cart).not.toContain("setFieldErrors");
  });
});
