import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  confirmVersion,
  decideVersionPoll,
  hasExpiredAssignment,
  initialVersionPollState,
  isAssignmentExpiredRow,
  nextPollDelayMs,
  openOrdersSignature,
  ordersSignature,
  shouldPoll,
  VERSION_REFRESH_RETRY_MS,
  type OrderVersionRow,
} from "@/modules/orders/polling";
import { assignmentExpired } from "@/modules/team/assignment";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const NOW = Date.parse("2026-12-16T12:00:00.000Z");

function row(overrides: Partial<OrderVersionRow>): OrderVersionRow {
  return {
    id: "order-1",
    status: "received",
    updated_at: "2026-12-16T11:59:00.000Z",
    assigned_member_id: null,
    assignment_state: null,
    assignment_deadline_at: null,
    delivery_started_at: null,
    ...overrides,
  };
}

describe("ESTABILIDADE P0-1 - assinatura de versao dos pedidos abertos", () => {
  it("mesmo conjunto, qualquer ordem: mesma assinatura (sem refresh)", () => {
    const a = row({ id: "a" });
    const b = row({ id: "b", status: "preparing" });
    expect(ordersSignature([a, b], NOW)).toBe(ordersSignature([b, a], NOW));
  });

  it("pedido novo, transicao, atribuicao e conclusao mudam a assinatura", () => {
    const base = ordersSignature([row({})], NOW);
    expect(ordersSignature([row({}), row({ id: "order-2" })], NOW)).not.toBe(base);
    expect(
      ordersSignature([row({ status: "accepted", updated_at: "2026-12-16T12:00:01.000Z" })], NOW),
    ).not.toBe(base);
    expect(
      ordersSignature(
        [row({ status: "ready", assigned_member_id: "waiter-1", assignment_state: "awaiting_accept" })],
        NOW,
      ),
    ).not.toBe(base);
    // Concluir/cancelar tira do conjunto aberto: assinatura muda.
    expect(ordersSignature([], NOW)).not.toBe(base);
  });

  it("prazo de aceite vencendo (sem escrita) muda a assinatura e marca expirado", () => {
    const waiting = row({
      status: "ready",
      assigned_member_id: "waiter-1",
      assignment_state: "awaiting_accept",
      assignment_deadline_at: "2026-12-16T12:01:00.000Z",
    });
    const before = ordersSignature([waiting], NOW);
    const after = ordersSignature([waiting], NOW + 61_000);
    expect(after).not.toBe(before);
    expect(hasExpiredAssignment([waiting], NOW)).toBe(false);
    expect(hasExpiredAssignment([waiting], NOW + 61_000)).toBe(true);
  });

  it("isAssignmentExpiredRow concorda com assignmentExpired (team)", () => {
    const cases: Partial<OrderVersionRow>[] = [
      {},
      { assignment_state: "awaiting_accept", assignment_deadline_at: "2026-12-16T11:59:00.000Z" },
      { assignment_state: "awaiting_accept", assignment_deadline_at: "2026-12-16T12:01:00.000Z" },
      {
        assignment_state: "awaiting_accept",
        assignment_deadline_at: "2026-12-16T11:59:00.000Z",
        delivery_started_at: "2026-12-16T11:58:00.000Z",
      },
      { assignment_state: "accepted", assignment_deadline_at: "2026-12-16T11:59:00.000Z" },
      { assignment_state: "awaiting_accept", assignment_deadline_at: null },
    ];
    for (const c of cases) {
      const r = row(c);
      expect(isAssignmentExpiredRow(r, NOW)).toBe(assignmentExpired(r, new Date(NOW)));
    }
  });

  it("openOrdersSignature ignora fechados (base da pagina = endpoint)", () => {
    const open = row({});
    const closed = row({ id: "order-9", status: "completed" });
    expect(openOrdersSignature([open, closed], NOW)).toBe(ordersSignature([open], NOW));
  });
});

describe("ESTABILIDADE P0-1 - so recarrega quando a versao muda", () => {
  it("primeiro poll sem base adota a assinatura, sem refresh", () => {
    const d = decideVersionPoll(initialVersionPollState(null), "sig-a", NOW);
    expect(d.refresh).toBe(false);
    expect(d.state.confirmed).toBe("sig-a");
  });

  it("assinatura igual: nenhum refresh, ciclo apos ciclo", () => {
    let state = initialVersionPollState("sig-a");
    for (let i = 0; i < 10; i++) {
      const d = decideVersionPoll(state, "sig-a", NOW + i * 8_000);
      expect(d.refresh).toBe(false);
      state = d.state;
    }
  });

  it("assinatura nova: um refresh; aguardando pousar nao repete", () => {
    const d1 = decideVersionPoll(initialVersionPollState("sig-a"), "sig-b", NOW);
    expect(d1.refresh).toBe(true);
    const d2 = decideVersionPoll(d1.state, "sig-b", NOW + 8_000);
    expect(d2.refresh).toBe(false);
    // Refresh pousou (prop nova confirma): volta ao silencio.
    const confirmed = confirmVersion(d2.state, "sig-b");
    expect(decideVersionPoll(confirmed, "sig-b", NOW + 16_000).refresh).toBe(false);
  });

  it("refresh que nao pousou (1102/rede) tenta de novo apos o retry", () => {
    const d1 = decideVersionPoll(initialVersionPollState("sig-a"), "sig-b", NOW);
    const d2 = decideVersionPoll(d1.state, "sig-b", NOW + VERSION_REFRESH_RETRY_MS);
    expect(d2.refresh).toBe(true);
  });

  it("confirmOnRefresh (visao filtrada) nao recarrega em loop", () => {
    const d1 = decideVersionPoll(initialVersionPollState("sig-a"), "sig-b", NOW, {
      confirmOnRefresh: true,
    });
    expect(d1.refresh).toBe(true);
    const d2 = decideVersionPoll(d1.state, "sig-b", NOW + 60_000, { confirmOnRefresh: true });
    expect(d2.refresh).toBe(false);
  });
});

describe("ESTABILIDADE P0-1 - backoff e pausa em aba oculta", () => {
  it("sucesso mantem a base; erro dobra ate o teto de 30s", () => {
    expect(nextPollDelayMs(8_000, 0)).toBe(8_000);
    expect(nextPollDelayMs(8_000, 1)).toBe(16_000);
    expect(nextPollDelayMs(8_000, 2)).toBe(30_000);
    expect(nextPollDelayMs(8_000, 5)).toBe(30_000);
    expect(nextPollDelayMs(10_000, 1)).toBe(20_000);
  });

  it("so polla com a aba visivel", () => {
    expect(shouldPoll("visible")).toBe(true);
    expect(shouldPoll("hidden")).toBe(false);
    expect(shouldPoll("prerender")).toBe(false);
  });
});

describe("ESTABILIDADE P0-1 - guardas de codigo (polling leve)", () => {
  it("order-alerts: sessao enxuta e expire so com vencida na consulta", () => {
    const src = read("src/app/api/manager/order-alerts/route.ts");
    expect(src).toContain("getPollingMember");
    expect(src).not.toContain("getCurrentManager");
    expect(src).toMatch(/hasExpiredAssignment\(rows/);
    // expireAssignments aparece uma vez, dentro da guarda de vencida.
    expect(src.match(/expireAssignments\(/g)).toHaveLength(1);
    expect(src.indexOf("hasExpiredAssignment")).toBeLessThan(src.indexOf("expireAssignments("));
  });

  it("orders-version: uma consulta enxuta de abertos + sessao enxuta", () => {
    const src = read("src/app/api/manager/orders-version/route.ts");
    expect(src).toContain("getPollingMember");
    expect(src).toContain("OPEN_ORDER_STATUSES");
    expect(src).toContain("ordersSignature");
    expect(src).not.toContain("order_items");
    expect(src).not.toContain("listOrders(");
  });

  it("sessao enxuta: tenant vem do vinculo, nunca de parametro", () => {
    const src = read("src/lib/auth/polling-session.ts");
    expect(src).toContain('.eq("user_id", user.id)');
    expect(src).toContain("tenantId: member.tenant_id");
    expect(src).not.toMatch(/searchParams|request\./);
  });

  it("clientes: sem setInterval de refresh; usam polling adaptativo/versao", () => {
    for (const file of [
      "src/modules/orders/components/GlobalOrderAlert.tsx",
      "src/modules/orders/components/OrdersAutoRefresh.tsx",
      "src/modules/team/components/OperationAutoRefresh.tsx",
      "src/modules/orders/components/OrderTracking.tsx",
    ]) {
      const src = read(file);
      expect(src, file).not.toMatch(/setInterval\([^)]*router\.refresh/);
      expect(src, file).not.toMatch(/setInterval\(load/);
      expect(src, file).toMatch(/useAdaptivePoll|useOrdersVersionRefresh/);
    }
    const hook = read("src/modules/orders/components/useAdaptivePolling.ts");
    expect(hook).toContain("visibilitychange");
    expect(hook).toContain("nextPollDelayMs");
    expect(hook).toContain("/api/manager/orders-version");
  });

  it("listOrders focado: abertos + fechados recentes limitados, sem limit 100", () => {
    const src = read("src/modules/orders/service.ts");
    expect(src).toContain("OPEN_ORDERS_LIMIT");
    expect(src).toContain("RECENT_CLOSED_ORDERS_LIMIT");
    expect(src).toContain("FILTERED_ORDERS_LIMIT");
    expect(src).not.toContain(".limit(100)");
  });
});
