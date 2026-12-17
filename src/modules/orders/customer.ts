/**
 * orders - regras puras da experiencia do cliente (UX 2026-12-15).
 * Sem banco, sem Next, sem DOM: preferencias e dados que vivem SOMENTE
 * no aparelho do cliente (localStorage) sao lidos/escritos pelos
 * componentes; aqui ficam as chaves, o parse defensivo e as validacoes
 * testaveis.
 *
 * Decisoes de armazenamento:
 * - Perfil (nome/telefone/cep/endereço/referencia): GLOBAL no aparelho
 *   (katagrowth-customer-profile). Sao dados da pessoa, não do
 *   restaurante; pre-preenche qualquer cardápio. Cliente pode apagar
 *   no checkout ("apagar meus dados salvos"). Nunca vai ao servidor
 *   além do próprio pedido.
 * - Rascunho do checkout: POR RESTAURANTE
 *   (katagrowth-checkout-<slug>), incluindo modo de entrega, pagamento,
 *   observação e a chave de idempotencia — voltar do modal, recarregar
 *   ou sair e voltar pelo link não apaga o que foi digitado.
 * - Visualizacao lista/grade: POR RESTAURANTE
 *   (katagrowth-menu-view-<slug>).
 * - Ultimo cardápio visitado: POR RESTAURANTE
 *   (katagrowth-last-menu-<slug>), guarda caminho+query (inclui
 *   ?mesa=&qr=) para "voltar ao cardápio" do acompanhamento cair no
 *   mesmo lugar, com a mesa certa.
 */
import type { Fulfillment, OrderIssueCategory, OrderStatus, PaymentMethod } from "@/modules/orders/types";
import { formatCep, isValidCep } from "@/modules/orders/cep";

/* ---------------- visualizacao do cardápio ---------------- */

export type MenuViewMode = "list" | "grid";

export function menuViewStorageKey(tenantSlug: string): string {
  return `katagrowth-menu-view-${tenantSlug}`;
}

/** Preferencia salva válida ou null (usa o padrão do template). */
export function parseMenuViewMode(raw: string | null | undefined): MenuViewMode | null {
  return raw === "list" || raw === "grid" ? raw : null;
}

/** Ancora da secao de uma categoria (chips de navegacao). */
export function categoryAnchorId(categoryId: string): string {
  return `categoria-${categoryId}`;
}

/* ---------------- perfil salvo no aparelho ---------------- */

export interface CustomerProfile {
  name: string;
  phone: string;
  /**
   * CEP formatado (00000-000), só no aparelho para pré-preencher o
   * checkout. Opcional e retrocompatível: perfis salvos antes do CEP
   * não têm o campo, e quem monta perfil sem CEP continua válido.
   */
  cep?: string;
  address: string;
  reference: string;
  /** Endereço estruturado (0026); perfis antigos não têm. */
  street?: string;
  number?: string;
  district?: string;
  complement?: string;
  city?: string;
  uf?: string;
}

export const CUSTOMER_PROFILE_KEY = "katagrowth-customer-profile";

const clean = (v: unknown, max: number): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

export function parseCustomerProfile(raw: string | null | undefined): CustomerProfile | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const cepRaw = clean(data.cep, 9);
    const profile: CustomerProfile = {
      name: clean(data.name, 80),
      phone: clean(data.phone, 30),
      // Sem CEP salvo (perfil antigo): campo ausente, não string vazia.
      cep: cepRaw ? formatCep(cepRaw) : undefined,
      address: clean(data.address, 300),
      reference: clean(data.reference, 200),
      street: clean(data.street, 160) || undefined,
      number: clean(data.number, 20) || undefined,
      district: clean(data.district, 80) || undefined,
      complement: clean(data.complement, 120) || undefined,
      city: clean(data.city, 80) || undefined,
      uf: clean(data.uf, 2) || undefined,
    };
    return profile.name || profile.phone || profile.cep || profile.address ? profile : null;
  } catch {
    return null;
  }
}

export function serializeCustomerProfile(profile: CustomerProfile): string {
  return JSON.stringify({
    name: clean(profile.name, 80),
    phone: clean(profile.phone, 30),
    // undefined some no JSON: perfil sem CEP serializa como antes.
    cep: profile.cep ? formatCep(profile.cep) : undefined,
    address: clean(profile.address, 300),
    reference: clean(profile.reference, 200),
    street: profile.street ? clean(profile.street, 160) : undefined,
    number: profile.number ? clean(profile.number, 20) : undefined,
    district: profile.district ? clean(profile.district, 80) : undefined,
    complement: profile.complement ? clean(profile.complement, 120) : undefined,
    city: profile.city ? clean(profile.city, 80) : undefined,
    uf: profile.uf ? clean(profile.uf, 2) : undefined,
  });
}

/* ---------------- rascunho do checkout ---------------- */

export interface CheckoutDraft {
  fulfillment: Fulfillment;
  /** Mesa escolhida manualmente (troca de modo sem perder o carrinho). */
  tableId: string;
  name: string;
  phone: string;
  /** CEP formatado do delivery; rascunhos antigos não tem (parse poe ""). */
  cep?: string;
  address: string;
  reference: string;
  street?: string;
  number?: string;
  district?: string;
  complement?: string;
  city?: string;
  uf?: string;
  payment: PaymentMethod;
  notes: string;
  /** Mesma chave enquanto o rascunho vive: reenviar não duplica. */
  idempotencyKey: string;
}

export function checkoutDraftStorageKey(tenantSlug: string): string {
  return `katagrowth-checkout-${tenantSlug}`;
}

export function lastMenuStorageKey(tenantSlug: string): string {
  return `katagrowth-last-menu-${tenantSlug}`;
}

/** So caminho interno do cardápio pode ser restaurado (nunca URL externa). */
export function parseLastMenuPath(raw: string | null | undefined, tenantSlug: string): string {
  const fallback = `/menu/${tenantSlug}`;
  if (!raw || !raw.startsWith(`/menu/${tenantSlug}`)) return fallback;
  if (/^https?:/i.test(raw) || raw.includes("//")) return fallback;
  return raw.slice(0, 500);
}

export function parseCheckoutDraft(raw: string | null | undefined): CheckoutDraft | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const fulfillment: Fulfillment =
      data.fulfillment === "table" || data.fulfillment === "pickup" ? data.fulfillment : "delivery";
    const payment: PaymentMethod =
      data.payment === "cash" || data.payment === "card" ? data.payment : "pix";
    const idempotencyKey = clean(data.idempotencyKey, 80);
    return {
      fulfillment,
      tableId: clean(data.tableId, 64),
      name: clean(data.name, 80),
      phone: clean(data.phone, 30),
      cep: formatCep(clean(data.cep, 9)),
      address: clean(data.address, 300),
      reference: clean(data.reference, 200),
      street: clean(data.street, 160),
      number: clean(data.number, 20),
      district: clean(data.district, 80),
      complement: clean(data.complement, 120),
      city: clean(data.city, 80),
      uf: clean(data.uf, 2),
      payment,
      notes: clean(data.notes, 300),
      idempotencyKey: idempotencyKey.length >= 8 ? idempotencyKey : "",
    };
  } catch {
    return null;
  }
}

/* ---------------- telefone BR ---------------- */

export function phoneDigits(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2);
  return digits.slice(0, 11);
}

/** Mascara amigavel: (47) 99999-1234 / (47) 3333-1234. */
export function formatPhoneBR(value: string): string {
  const d = phoneDigits(value);
  if (d.length <= 2) return d ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isValidPhoneBR(value: string): boolean {
  const d = phoneDigits(value);
  if (d.length < 10 || d.length > 11) return false;
  const ddd = Number.parseInt(d.slice(0, 2), 10);
  if (ddd < 11 || ddd > 99) return false;
  // Celular de 11 digitos começa com 9 após o DDD.
  if (d.length === 11 && d[2] !== "9") return false;
  return true;
}

/* ---------------- validacao inline do checkout ---------------- */

export interface CheckoutFields {
  fulfillment: Fulfillment;
  name: string;
  phone: string;
  address: string;
  /**
   * CEP digitado (delivery). Opcional: vazio = endereço manual, válido.
   * Preenchido e incompleto gera aviso junto do campo, mas NÃO trava o
   * pedido (regra do ViaCEP em cep.ts: CEP é conveniência, quem manda
   * é o endereço). Ver `checkoutBlockingErrors`.
   */
  cep?: string;
  /** Endereço estruturado (0026): presentes = validam rua/número/bairro. */
  street?: string;
  number?: string;
  district?: string;
  /**
   * Mesa definida (QR escaneado ou escolha manual). Só importa em
   * fulfillment "table"; `false` = nenhuma mesa escolhida. Ausente
   * (chamadores antigos) não gera erro de mesa.
   */
  tableChosen?: boolean;
}

/** Campos do checkout na ordem em que aparecem na tela (foco/rolagem). */
export type CheckoutField = "table" | "name" | "phone" | "cep" | "address" | "street" | "number" | "district";

export const CHECKOUT_FIELD_ORDER: CheckoutField[] = ["table", "name", "phone", "cep", "street", "number", "district", "address"];

export type CheckoutFieldErrors = Partial<Record<CheckoutField, string>>;

/**
 * Erros por campo, mensagens claras para exibir junto de cada input
 * (ao sair do campo e ao tentar enviar). Falta e inválido têm
 * mensagens diferentes: o cliente sabe se precisa preencher ou corrigir.
 */
export function validateCheckoutFields(fields: CheckoutFields): CheckoutFieldErrors {
  const errors: CheckoutFieldErrors = {};
  if (fields.fulfillment === "table" && fields.tableChosen === false) {
    errors.table = "Escolha a mesa em que você está (ou escaneie o QR Code da mesa).";
  }
  if (fields.fulfillment !== "table" && fields.name.trim().length < 2) {
    errors.name =
      fields.name.trim().length === 0
        ? "Informe seu nome para o restaurante identificar o pedido."
        : "Nome muito curto — confira se digitou o nome todo.";
  }
  if (fields.fulfillment === "delivery") {
    if (!fields.phone.trim()) {
      errors.phone = "Informe seu telefone/WhatsApp com DDD para o entregador falar com você.";
    } else if (!isValidPhoneBR(fields.phone)) {
      errors.phone = "Telefone inválido: confira o DDD e o número, ex.: (47) 99999-1234.";
    }
    if (fields.cep?.trim() && !isValidCep(fields.cep)) {
      errors.cep =
        "CEP incompleto: são 8 dígitos. Complete, apague ou siga com o endereço manual abaixo.";
    }
    if (fields.street !== undefined || fields.number !== undefined || fields.district !== undefined) {
      if (!fields.street?.trim()) errors.street = "Informe a rua/avenida da entrega.";
      if (!fields.number?.trim()) errors.number = "Informe o número (ou S/N).";
      if (!fields.district?.trim()) errors.district = "Informe o bairro — é ele que define a taxa de entrega.";
    } else if (fields.address.trim().length < 8) {
      errors.address =
        fields.address.trim().length === 0
          ? "Informe o endereço completo: rua, número e bairro."
          : "Endereço muito curto: inclua rua, número e bairro.";
    }
  }
  if (fields.fulfillment === "pickup" && fields.phone.trim() && !isValidPhoneBR(fields.phone)) {
    errors.phone = "Telefone inválido: confira o DDD e o número, ou deixe em branco.";
  }
  return errors;
}

/**
 * Erros que impedem o envio. O CEP incompleto fica de fora de
 * propósito: com o endereço preenchido o pedido vai do mesmo jeito
 * (o aviso continua junto do campo para o cliente corrigir se quiser).
 */
export function checkoutBlockingErrors(errors: CheckoutFieldErrors): CheckoutFieldErrors {
  const blocking: CheckoutFieldErrors = {};
  for (const field of CHECKOUT_FIELD_ORDER) {
    if (field !== "cep" && errors[field]) blocking[field] = errors[field];
  }
  return blocking;
}

/** Primeiro campo com problema na ordem da tela (destino do foco). */
export function firstCheckoutErrorField(errors: CheckoutFieldErrors): CheckoutField | null {
  return CHECKOUT_FIELD_ORDER.find((field) => errors[field]) ?? null;
}

const CHECKOUT_MISSING_LABELS: Partial<Record<CheckoutField, string>> = {
  table: "escolher a mesa",
  name: "seu nome",
  phone: "telefone/WhatsApp válido",
  address: "endereço completo",
  street: "rua da entrega",
  number: "número da casa/prédio",
  district: "bairro da entrega",
};

/**
 * O que falta para enviar, em linguagem curta e na ordem da tela —
 * alimenta o texto junto do botão (nunca botão morto sem explicação).
 * CEP incompleto não entra: não bloqueia o envio.
 */
export function checkoutMissingLabels(errors: CheckoutFieldErrors): string[] {
  return CHECKOUT_FIELD_ORDER.flatMap((field) => {
    const label = CHECKOUT_MISSING_LABELS[field];
    return errors[field] && label ? [label] : [];
  });
}

/* ---------------- cancelamento e avaliação ---------------- */

/** Cliente cancela sozinho apenas enquanto o pedido esta "recebido". */
export function canCustomerCancel(status: OrderStatus): boolean {
  return status === "received";
}

export function assertCustomerCanCancel(status: OrderStatus): void {
  if (status === "cancelled") throw new Error("Este pedido já está cancelado.");
  if (status === "completed") throw new Error("Pedido concluído não pode ser cancelado.");
  if (!canCustomerCancel(status)) {
    throw new Error(
      "O restaurante já aceitou seu pedido. Para cancelar agora, fale direto com o restaurante.",
    );
  }
}

/** Avaliação válida: inteiro de 1 a 5. */
export function isValidRating(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

/** Avalia uma única vez, somente depois de concluido. */
export function canRateOrder(status: OrderStatus, currentRating: number | null | undefined): boolean {
  return status === "completed" && (currentRating === null || currentRating === undefined);
}

/* ---------------- mensagem de acompanhamento por status/modo ---------------- */

export interface TrackingMessage {
  title: string;
  text: string;
}

/**
 * Mensagem do acompanhamento do cliente. "ready" muda por modo:
 * retirada = pronto no balcão; mesa = garçom a caminho (se já saiu)
 * ou pronto para levar; delivery = saiu para entrega (se já saiu).
 */
export function trackingMessage(order: {
  status: OrderStatus;
  fulfillment: Fulfillment;
  table_number?: number | null;
  delivery_started_at?: string | null;
}): TrackingMessage {
  switch (order.status) {
    case "received":
      return { title: "Pedido recebido", text: "O restaurante já vê seu pedido e vai confirmar em instantes." };
    case "accepted":
      return { title: "Pedido aceito", text: "O restaurante aceitou seu pedido. Já já começa o preparo." };
    case "preparing":
      return { title: "Preparando", text: "Seu pedido está sendo preparado com capricho." };
    case "ready":
      if (order.fulfillment === "pickup") {
        return {
          title: "Pronto para retirada!",
          text: "Seu pedido está pronto. Retire no balcão informando seu nome ou o código do pedido.",
        };
      }
      if (order.fulfillment === "table") {
        return order.delivery_started_at
          ? {
              title: "A caminho da sua mesa",
              text: `O garçom está levando seu pedido para a Mesa ${order.table_number ?? ""}.`.trim(),
            }
          : { title: "Pedido pronto", text: "Seu pedido ficou pronto e já será levado para a sua mesa." };
      }
      return order.delivery_started_at
        ? { title: "Saiu para entrega", text: "O entregador já saiu com seu pedido. Fique de olho no telefone." }
        : { title: "Pedido pronto", text: "Seu pedido ficou pronto e já sai para entrega." };
    case "completed":
      return { title: "Pedido concluído. Obrigado!", text: "Esperamos que tenha gostado. Volte sempre!" };
    case "cancelled":
      return { title: "Pedido cancelado", text: "Este pedido foi cancelado e não será preparado." };
  }
}

/* ---------------- pedido salvo no aparelho (acompanhamento visível) ---------------- */

/**
 * Feedback da Fábia Vitória (2026-12-16): depois de pedir, o cliente
 * não achava onde acompanhar o pedido. O pedido fica salvo NO
 * APARELHO (token é a chave, sem login): o cardápio mostra a faixa
 * persistente "Acompanhar pedido" enquanto houver pedido ativo e a
 * conta do cliente lista os pedidos recentes deste aparelho.
 * Nada disso vai ao servidor além da consulta pelo próprio token.
 */
export interface SavedOrder {
  token: string;
  tenantSlug: string;
  shortCode: string | null;
  /** ISO de quando o pedido foi feito/aberto neste aparelho. */
  placedAt: string;
}

export const ORDER_HISTORY_KEY = "katagrowth-order-history";
export const ORDER_HISTORY_MAX = 10;

export function activeOrderStorageKey(tenantSlug: string): string {
  return `katagrowth-active-order-${tenantSlug}`;
}

const TOKEN_RE = /^[a-f0-9]{32}$/;

function parseSavedOrderValue(data: unknown): SavedOrder | null {
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  const token = clean(row.token, 64);
  const tenantSlug = clean(row.tenantSlug, 63);
  if (!TOKEN_RE.test(token) || !/^[a-z0-9][a-z0-9-]*$/.test(tenantSlug)) return null;
  const placedAt = clean(row.placedAt, 40);
  return {
    token,
    tenantSlug,
    shortCode: clean(row.shortCode, 20) || null,
    placedAt: Number.isNaN(Date.parse(placedAt)) ? new Date(0).toISOString() : placedAt,
  };
}

export function parseSavedOrder(raw: string | null | undefined): SavedOrder | null {
  if (!raw) return null;
  try {
    return parseSavedOrderValue(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function serializeSavedOrder(order: SavedOrder): string {
  return JSON.stringify(order);
}

export function parseOrderHistory(raw: string | null | undefined): SavedOrder[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    const list: SavedOrder[] = [];
    for (const entry of data) {
      const parsed = parseSavedOrderValue(entry);
      if (parsed && !seen.has(parsed.token)) {
        seen.add(parsed.token);
        list.push(parsed);
      }
    }
    return list.slice(0, ORDER_HISTORY_MAX);
  } catch {
    return [];
  }
}

/** Novo pedido entra no topo; mesmo token não duplica; teto de 10. */
export function upsertOrderHistory(list: SavedOrder[], order: SavedOrder): SavedOrder[] {
  return [order, ...list.filter((entry) => entry.token !== order.token)].slice(
    0,
    ORDER_HISTORY_MAX,
  );
}

/** Pedido ainda em andamento (faixa de acompanhamento fica visível). */
export function isActiveOrderStatus(status: OrderStatus): boolean {
  return status !== "completed" && status !== "cancelled";
}

/**
 * Etapas do acompanhamento em linguagem simples, por modo de
 * entrega: recebido → aceito → preparando → pronto/saiu → entregue.
 */
export function trackingStepLabels(fulfillment: Fulfillment): string[] {
  const ready =
    fulfillment === "pickup"
      ? "Pronto para retirar"
      : fulfillment === "delivery"
        ? "Saiu para entrega"
        : "A caminho da mesa";
  return ["Recebido", "Aceito", "Preparando", ready, "Entregue"];
}

/* ---------------- relato de problema do pedido ---------------- */


export const ORDER_ISSUE_LABELS: Record<OrderIssueCategory, string> = {
  missing_item: "Faltou um item",
  wrong_item: "Veio item errado",
  cold: "Chegou frio",
  other: "Outro problema",
};

export const ORDER_ISSUE_CATEGORIES = Object.keys(
  ORDER_ISSUE_LABELS,
) as OrderIssueCategory[];

/** Anti-spam: no máximo 5 envios por pedido (editar conta como envio). */
export const MAX_ORDER_ISSUE_REPORTS = 5;

/**
 * Cliente relata problema durante o andamento e depois da entrega
 * ("meu pedido veio faltando algo"). Pedido cancelado não: o motivo
 * do cancelamento já é o registro.
 */
export function canReportOrderIssue(status: OrderStatus): boolean {
  return status !== "cancelled";
}

export function isOrderIssueCategory(value: unknown): value is OrderIssueCategory {
  return (
    value === "missing_item" || value === "wrong_item" || value === "cold" || value === "other"
  );
}

/** Erro de validação do relato, ou null se estiver válido. */
export function validateOrderIssue(
  category: unknown,
  message: string | null | undefined,
): string | null {
  if (!isOrderIssueCategory(category)) {
    return "Escolha o que aconteceu: faltou item, veio errado, chegou frio ou outro problema.";
  }
  const text = (message ?? "").trim();
  if (category === "other" && text.length < 3) {
    return "Conte rapidinho o que houve para o restaurante entender.";
  }
  if (text.length > 500) return "Mensagem muito longa: resuma em até 500 caracteres.";
  return null;
}
