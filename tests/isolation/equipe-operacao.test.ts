import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  canAccessManagerPath,
  canAdvanceKitchen,
  canCancelOrders,
  canManageCatalog,
  canManageTeam,
  navForRole,
  roleHomePath,
} from "@/lib/auth/roles";
import { canTakeAnother, pickAssignee, type AssignmentCandidate } from "@/modules/team/assignment";
import { deliveryRoleFor } from "@/modules/team/types";
import { normalizeEmail, operationSettingsSchema, signupSchema, teamMemberSchema } from "@/modules/team/schemas";
import { canTransitionOrder, priceCart, validateManualTable, type CatalogSnapshot } from "@/modules/orders/pricing";
import { createOrderSchema } from "@/modules/orders/schemas";
import { parseCheckoutDraft, trackingMessage } from "@/modules/orders/customer";
import { DEFAULT_ORDER_SETTINGS } from "@/modules/orders/types";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const BURGER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TABLE = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

function candidate(overrides: Partial<AssignmentCandidate>): AssignmentCandidate {
  return {
    id: "m1",
    tenant_id: TENANT,
    role: "waiter",
    status: "active",
    availability: "available",
    last_assigned_at: null,
    created_at: "2026-12-16T10:00:00.000Z",
    activeDeliveries: 0,
    ...overrides,
  };
}

describe("EQUIPE - atribuicao automatica justa", () => {
  it("mesa vai para garcom, delivery para entregador, retirada para ninguem", () => {
    expect(deliveryRoleFor("table")).toBe("waiter");
    expect(deliveryRoleFor("delivery")).toBe("courier");
    expect(deliveryRoleFor("pickup")).toBeNull();
    const team = [candidate({ id: "w1" }), candidate({ id: "c1", role: "courier" })];
    expect(pickAssignee(team, TENANT, "table", 1)?.id).toBe("w1");
    expect(pickAssignee(team, TENANT, "delivery", 1)?.id).toBe("c1");
    expect(pickAssignee(team, TENANT, "pickup", 1)).toBeNull();
  });

  it("ocupado, offline, pendente, desativado e outro tenant nao recebem", () => {
    const team = [
      candidate({ id: "busy", availability: "busy" }),
      candidate({ id: "off", availability: "offline" }),
      candidate({ id: "pend", status: "pending" }),
      candidate({ id: "inativo", status: "inactive" }),
      candidate({ id: "outro", tenant_id: OTHER }),
    ];
    expect(pickAssignee(team, TENANT, "table", 1)).toBeNull();
  });

  it("fila justa: menos entregas ativas, depois quem espera ha mais tempo", () => {
    const team = [
      candidate({ id: "a", activeDeliveries: 1, last_assigned_at: "2026-12-16T09:00:00.000Z" }),
      candidate({ id: "b", activeDeliveries: 0, last_assigned_at: "2026-12-16T11:00:00.000Z" }),
      candidate({ id: "c", activeDeliveries: 0, last_assigned_at: "2026-12-16T08:00:00.000Z" }),
      candidate({ id: "d", activeDeliveries: 0, last_assigned_at: null }),
    ];
    // max 2: a tem 1 ativa, sai da frente; d nunca recebeu, vai primeiro.
    expect(pickAssignee(team, TENANT, "table", 2)?.id).toBe("d");
    // Sem d: c espera desde as 08h, antes de b (11h).
    expect(pickAssignee(team.slice(0, 3), TENANT, "table", 2)?.id).toBe("c");
    // max 1: quem ja tem entrega ativa nao recebe outra automatica.
    expect(pickAssignee([team[0]], TENANT, "table", 1)).toBeNull();
    expect(pickAssignee([team[0]], TENANT, "table", 2)?.id).toBe("a");
  });

  it("segundo simultaneo manual conforme configuracao", () => {
    const busyWaiter = { role: "waiter" as const, status: "active" as const, activeDeliveries: 1 };
    expect(canTakeAnother(busyWaiter, "table", 1)).toBe(false);
    expect(canTakeAnother(busyWaiter, "table", 2)).toBe(true);
    expect(canTakeAnother({ ...busyWaiter, activeDeliveries: 2 }, "table", 2)).toBe(false);
    expect(canTakeAnother(busyWaiter, "delivery", 2)).toBe(false);
    expect(canTakeAnother({ ...busyWaiter, status: "inactive" }, "table", 2)).toBe(false);
  });
});

describe("EQUIPE - acesso por funcao", () => {
  it("cada funcao so acessa suas telas; dono/gerente/atendente veem tudo", () => {
    expect(canAccessManagerPath("waiter", "/manager/waiter")).toBe(true);
    expect(canAccessManagerPath("waiter", "/manager/orders")).toBe(true);
    expect(canAccessManagerPath("waiter", "/manager/finance")).toBe(false);
    expect(canAccessManagerPath("waiter", "/manager/team")).toBe(false);
    expect(canAccessManagerPath("waiter", "/manager")).toBe(false);
    expect(canAccessManagerPath("kitchen", "/manager/kitchen")).toBe(true);
    expect(canAccessManagerPath("kitchen", "/manager/catalog")).toBe(false);
    expect(canAccessManagerPath("courier", "/manager/courier")).toBe(true);
    expect(canAccessManagerPath("courier", "/manager/kitchen")).toBe(false);
    for (const role of ["owner", "manager", "staff"] as const) {
      expect(canAccessManagerPath(role, "/manager/finance")).toBe(true);
      expect(canAccessManagerPath(role, "/manager/team")).toBe(true);
    }
  });

  it("tela inicial e navegacao por funcao", () => {
    expect(roleHomePath("waiter")).toBe("/manager/waiter");
    expect(roleHomePath("kitchen")).toBe("/manager/kitchen");
    expect(roleHomePath("courier")).toBe("/manager/courier");
    expect(roleHomePath("owner")).toBe("/manager");
    expect(navForRole("waiter").map((i) => i.href)).toEqual(["/manager/orders", "/manager/waiter"]);
    expect(navForRole("owner").some((i) => i.href === "/manager/team")).toBe(true);
    expect(navForRole("staff").some((i) => i.href === "/manager/team")).toBe(false);
  });

  it("backend: quem avanca, cancela, escreve e gerencia equipe", () => {
    expect(canAdvanceKitchen("kitchen")).toBe(true);
    expect(canAdvanceKitchen("waiter")).toBe(false);
    expect(canAdvanceKitchen("courier")).toBe(false);
    expect(canCancelOrders("staff")).toBe(true);
    expect(canCancelOrders("kitchen")).toBe(false);
    expect(canManageCatalog("waiter")).toBe(false);
    expect(canManageTeam("manager")).toBe(true);
    expect(canManageTeam("staff")).toBe(false);
  });
});

describe("OPERACAO - status ready e compatibilidade", () => {
  it("fluxo received->accepted->preparing->ready->completed", () => {
    expect(canTransitionOrder("preparing", "ready")).toBe(true);
    expect(canTransitionOrder("ready", "completed")).toBe(true);
    expect(canTransitionOrder("ready", "cancelled")).toBe(true);
    expect(canTransitionOrder("accepted", "ready")).toBe(false);
    expect(canTransitionOrder("received", "ready")).toBe(false);
    // Compatibilidade com pedidos antigos/conclusao direta.
    expect(canTransitionOrder("preparing", "completed")).toBe(true);
    expect(canTransitionOrder("completed", "ready")).toBe(false);
  });

  it("acompanhamento: pronto muda por modo e saida", () => {
    expect(trackingMessage({ status: "ready", fulfillment: "pickup" }).title).toMatch(/retirada/i);
    expect(
      trackingMessage({ status: "ready", fulfillment: "table", table_number: 3, delivery_started_at: "x" }).title,
    ).toMatch(/caminho da sua mesa/i);
    expect(
      trackingMessage({ status: "ready", fulfillment: "delivery", delivery_started_at: "x" }).title,
    ).toMatch(/saiu para entrega/i);
    expect(trackingMessage({ status: "ready", fulfillment: "delivery" }).title).toMatch(/pronto/i);
  });
});

describe("OPERACAO - troca de modo e mesa manual", () => {
  const catalog: CatalogSnapshot = {
    products: [
      { id: BURGER, tenant_id: TENANT, name: "X-Burger", price_cents: 2590, is_available: true, deleted_at: null },
    ],
    groups: [],
    options: [],
    productGroupIds: new Map(),
  };
  const items = [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [] }];
  const settings = { ...DEFAULT_ORDER_SETTINGS, deliveryFeeCents: 700 };

  it("mesmos itens: delivery cobra taxa, mesa/retirada nao (total do servidor)", () => {
    expect(priceCart(TENANT, items, catalog, "delivery", settings).totalCents).toBe(3290);
    expect(priceCart(TENANT, items, catalog, "table", settings).totalCents).toBe(2590);
    expect(priceCart(TENANT, items, catalog, "pickup", settings).totalCents).toBe(2590);
  });

  it("checkout de mesa aceita QR ou mesa escolhida; sem nenhum, recusa", () => {
    const base = {
      tenantSlug: "cantina-teste",
      fulfillment: "table" as const,
      paymentMethod: "pix" as const,
      idempotencyKey: "chave-teste-123",
      items: [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [] }],
    };
    expect(createOrderSchema.safeParse({ ...base, tableId: TABLE }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...base, qrToken: "token-qr" }).success).toBe(true);
    expect(createOrderSchema.safeParse(base).success).toBe(false);
  });

  it("mesa manual valida tenant/ativa; rascunho preserva modo e mesa", () => {
    expect(
      validateManualTable(TENANT, { id: TABLE, tenant_id: TENANT, number: 4, deleted_at: null }),
    ).toEqual({ tableId: TABLE, tableNumber: 4 });
    expect(() =>
      validateManualTable(TENANT, { id: TABLE, tenant_id: OTHER, number: 4, deleted_at: null }),
    ).toThrow(/mesa válida/i);
    const draft = parseCheckoutDraft(
      JSON.stringify({
        fulfillment: "table",
        tableId: TABLE,
        name: "DayVi",
        phone: "47999991369",
        address: "Rua X, 1",
        payment: "pix",
        notes: "",
        idempotencyKey: "chave-teste-123",
      }),
    );
    expect(draft?.fulfillment).toBe("table");
    expect(draft?.tableId).toBe(TABLE);
    expect(draft?.address).toBe("Rua X, 1");
  });
});

describe("EQUIPE - convite, cadastro e configuracao", () => {
  it("convite normaliza e-mail; cadastro exige senha de 8+", () => {
    expect(normalizeEmail("  Maria@Email.com ")).toBe("maria@email.com");
    const invite = teamMemberSchema.parse({
      displayName: "Maria",
      email: "MARIA@email.com",
      role: "waiter",
    });
    expect(invite.email).toBe("maria@email.com");
    expect(signupSchema.safeParse({ name: "Maria", email: "maria@email.com", password: "curta" }).success).toBe(false);
    expect(
      signupSchema.safeParse({ name: "Maria", email: "maria@email.com", password: "senha-boa-123" }).success,
    ).toBe(true);
  });

  it("configuracao de operacao: fluxo e simultaneas validados", () => {
    expect(
      operationSettingsSchema.parse({ autoAssign: true, kitchenFlow: "auto", maxSimultaneous: 2 }),
    ).toEqual({ autoAssign: true, kitchenFlow: "auto", maxSimultaneous: 2, acceptTimeoutSeconds: 60 });
    expect(
      operationSettingsSchema.safeParse({ autoAssign: true, kitchenFlow: "auto", maxSimultaneous: 3 }).success,
    ).toBe(false);
  });
});

describe("EQUIPE - migration 0020 e isolamento estatico", () => {
  const migration = read("supabase/migrations/0020_equipe_operacao.sql");

  it("enums novos em parte separada e documentada", () => {
    expect(migration).toMatch(/alter type public\.member_role add value if not exists 'waiter'/);
    expect(migration).toMatch(/alter type public\.member_role add value if not exists 'kitchen'/);
    expect(migration).toMatch(/alter type public\.member_role add value if not exists 'courier'/);
    expect(migration).toMatch(/alter type public\.order_status add value if not exists 'ready'/);
    expect(migration).toMatch(/PARTE 1/);
    expect(migration).toMatch(/PARTE 2/);
  });

  it("colunas, operation_settings com RLS e grants completos", () => {
    for (const needle of [
      "display_name",
      "invited_email",
      "availability",
      "last_assigned_at",
      "assigned_member_id",
      "delivery_started_at",
      "table_selection",
      "create table if not exists public.operation_settings",
      "force row level security",
      "grant select on public.operation_settings to authenticated",
      "grant select, insert, update, delete on public.operation_settings to service_role",
      "grant select, insert, update, delete on public.tenant_members to service_role",
      "public_menu_tables",
    ]) {
      expect(migration).toContain(needle);
    }
    // Anon so ve mesas ativas de tenant ativo; nunca equipe/pedidos.
    expect(migration).not.toMatch(/grant[^;]*tenant_members[^;]*to anon/);
    expect(migration).not.toMatch(/grant[^;]*orders[^;]*to anon/);
  });

  it("escrita de equipe so no servidor apos validar funcao", () => {
    const service = read("src/modules/team/service.ts");
    expect(service).toContain("assertCanManageTarget");
    expect(service).toContain("activatePendingInvites");
    expect(service).toContain("assignReadyOrders");
    const teamActions = read("src/app/(manager)/manager/team/actions.ts");
    expect(teamActions).toContain("canManageTeam");
    const waiterActions = read("src/app/(manager)/manager/waiter/actions.ts");
    expect(waiterActions).toContain('manager.role !== "waiter"');
    const kitchenActions = read("src/app/(manager)/manager/kitchen/actions.ts");
    expect(kitchenActions).toContain("allowedOrderActions"); // prioridade global: permissao por funcao x tipo x status
    expect(kitchenActions).toContain("assignReadyOrders");
  });
});
