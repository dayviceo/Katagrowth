/**
 * Convite, contas e alerta de operacao (2026-12-16).
 * Diagnostico real: conta criada, Confirm email ligado sem confirmar,
 * 429 over_email_send_rate_limit nas retentativas, Google desligado.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mapAuthError } from "@/lib/auth/auth-errors";
import {
  generateInviteToken,
  hashInviteToken,
  inviteState,
  inviteWhatsAppUrl,
  sendInviteAutomatically,
} from "@/modules/team/invite";
import { parseSchedule, scheduleForDay, shiftState } from "@/modules/team/schedule";
import { assignmentExpired, pickAssignee, type AssignmentCandidate } from "@/modules/team/assignment";
import { parseCustomerProfile } from "@/modules/orders/customer";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("erros de auth especificos (nunca generico quando da para saber)", () => {
  it("rate limit de e-mail (429 real do diagnostico)", () => {
    const mapped = mapAuthError({ message: "email rate limit exceeded", code: "over_email_send_rate_limit", status: 429 });
    expect(mapped.code).toBe("email_rate_limit");
    expect(mapped.message).toMatch(/aguarde/i);
    expect(mapped.canResendConfirmation).toBe(true);
  });
  it("confirmacao pendente guia e permite reenviar", () => {
    const mapped = mapAuthError({ message: "Email not confirmed" });
    expect(mapped.code).toBe("email_not_confirmed");
    expect(mapped.canResendConfirmation).toBe(true);
  });
  it("e-mail ja existe, senha fraca, credencial invalida, Google desligado", () => {
    expect(mapAuthError("User already registered").code).toBe("email_exists");
    expect(mapAuthError("Password should be at least 8 characters").code).toBe("weak_password");
    expect(mapAuthError("Invalid login credentials").code).toBe("invalid_credentials");
    expect(mapAuthError("Unsupported provider: provider is not enabled").code).toBe("provider_disabled");
    expect(mapAuthError("Signups are disabled").code).toBe("signup_disabled");
  });
  it("desconhecido continua honesto, sem inventar motivo", () => {
    expect(mapAuthError("boom").code).toBe("unknown");
  });
});

describe("convite com link", () => {
  it("token aleatorio e hash estavel sem guardar o puro", async () => {
    const token = generateInviteToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(generateInviteToken()).not.toBe(token);
    const hash = await hashInviteToken(token);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(await hashInviteToken(token)).toBe(hash);
    expect(hash).not.toContain(token);
  });
  it("estados: valido, expirado, usado, invalido, desativado", () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    const past = new Date(Date.now() - 86400000).toISOString();
    expect(inviteState({ status: "pending", invite_expires_at: future, invite_used_at: null })).toBe("valid");
    expect(inviteState({ status: "pending", invite_expires_at: past, invite_used_at: null })).toBe("expired");
    expect(inviteState({ status: "pending", invite_expires_at: future, invite_used_at: future })).toBe("used");
    expect(inviteState({ status: "active", invite_expires_at: future, invite_used_at: null })).toBe("used");
    expect(inviteState(null)).toBe("invalid");
    expect(inviteState({ status: "inactive", invite_expires_at: future, invite_used_at: null })).toBe("inactive");
  });
  it("WhatsApp so com telefone valido e mensagem com o link", () => {
    const url = inviteWhatsAppUrl({
      phone: "(47) 99999-1234",
      employeeName: "Maria",
      restaurantName: "Cantina",
      roleLabel: "Garcom",
      url: "https://katagrowth.pages.dev/convite/abc",
    });
    expect(url).toContain("https://wa.me/5547999991234?text=");
    expect(decodeURIComponent(url!)).toContain("/convite/abc");
    expect(inviteWhatsAppUrl({ phone: "123", employeeName: "M", restaurantName: "C", roleLabel: "Garcom", url: "x" })).toBeNull();
  });
  it("e-mail/SMS automaticos desligados sem configuracao, sem fingir", async () => {
    const email = await sendInviteAutomatically({ channel: "email", to: "a@b.com", url: "x" });
    expect(email.sent).toBe(false);
    expect(email.reason).toMatch(/E-mail automático desligado/);
    const sms = await sendInviteAutomatically({ channel: "sms", to: "47999991234", url: "x" });
    expect(sms.sent).toBe(false);
    expect(sms.reason).toMatch(/pago/);
  });
});

describe("escala e turno", () => {
  const schedule = parseSchedule([
    { weekday: 2, start: "18:00", end: "23:00" },
    { weekday: 9, start: "18:00", end: "23:00" },
    { weekday: 3, start: "23:00", end: "18:00" },
    "lixo",
  ]);
  it("parse descarta invalido e horario invertido", () => {
    expect(schedule).toEqual([{ weekday: 2, start: "18:00", end: "23:00" }]);
  });
  it("turno proximo, em turno, terminado e sem escala", () => {
    // 2026-12-15 e terca (weekday 2); horarios em Sao Paulo (UTC-3).
    expect(scheduleForDay(schedule, new Date("2026-12-15T15:00:00Z"))?.start).toBe("18:00");
    expect(shiftState(schedule, new Date("2026-12-15T20:30:00Z")).state).toBe("starting_soon"); // 17:30 SP
    expect(shiftState(schedule, new Date("2026-12-15T22:00:00Z")).state).toBe("in_shift"); // 19:00 SP
    expect(shiftState(schedule, new Date("2026-12-16T02:30:00Z")).state).toBe("finished"); // 23:30 SP
    expect(shiftState(schedule, new Date("2026-12-16T22:00:00Z")).state).toBe("none"); // quarta 19:00 SP
    expect(shiftState(schedule, new Date("2026-12-15T13:00:00Z")).state).toBe("upcoming"); // 10:00 SP
  });
});

describe("alerta: recusa e timeout reatribuem ao proximo", () => {
  const candidate = (id: string, last: string | null): AssignmentCandidate => ({
    id,
    tenant_id: "t1",
    role: "waiter",
    status: "active",
    availability: "available",
    last_assigned_at: last,
    created_at: "2026-12-01T00:00:00Z",
    activeDeliveries: 0,
  });
  it("quem recusou nao recebe o mesmo pedido de novo", () => {
    const a = candidate("a", null);
    const b = candidate("b", "2026-12-15T00:00:00Z");
    expect(pickAssignee([a, b], "t1", "table", 1)?.id).toBe("a");
    expect(pickAssignee([a, b], "t1", "table", 1, ["a"])?.id).toBe("b");
    expect(pickAssignee([a, b], "t1", "table", 1, ["a", "b"])).toBeNull();
  });
  it("timeout so vence aguardando aceite sem ter saido", () => {
    const past = new Date(Date.now() - 1000).toISOString();
    const future = new Date(Date.now() + 60000).toISOString();
    expect(assignmentExpired({ assignment_state: "awaiting_accept", assignment_deadline_at: past })).toBe(true);
    expect(assignmentExpired({ assignment_state: "awaiting_accept", assignment_deadline_at: future })).toBe(false);
    expect(assignmentExpired({ assignment_state: "accepted", assignment_deadline_at: past })).toBe(false);
    expect(
      assignmentExpired({
        assignment_state: "awaiting_accept",
        assignment_deadline_at: past,
        delivery_started_at: past,
      }),
    ).toBe(false);
  });
});

describe("cliente convidado continua pedindo; conta so pre-preenche", () => {
  it("perfil do aparelho continua opcional e defensivo", () => {
    expect(parseCustomerProfile(null)).toBeNull();
    expect(parseCustomerProfile("{quebrado")).toBeNull();
    expect(parseCustomerProfile(JSON.stringify({ name: "Maria" }))?.name).toBe("Maria");
  });
  it("barra de conta e discreta e nao bloqueia o cardapio", () => {
    const bar = read("src/modules/menu/components/CustomerAccountBar.tsx");
    expect(bar).toContain("Convidado · conta opcional");
    expect(bar).toContain("/cliente/login");
    expect(bar).toContain("/cliente/cadastro");
    const menu = read("src/modules/menu/components/MenuBrowser.tsx");
    expect(menu).toContain("CustomerAccountBar");
  });
});

describe("migration 0021 e estrutura", () => {
  const sql = read("supabase/migrations/0021_convite_contas_alerta.sql");
  it("token hash, escala, aceite, avisos, push e perfil de cliente com RLS", () => {
    for (const needle of [
      "invite_token_hash",
      "invite_expires_at",
      "schedule jsonb",
      "accept_timeout_seconds",
      "assignment_state",
      "assignment_declined_member_ids",
      "create table if not exists public.notifications",
      "create table if not exists public.push_subscriptions",
      "create table if not exists public.customer_profiles",
      "force row level security",
      "grant select, update on public.notifications to authenticated",
    ]) {
      expect(sql).toContain(needle);
    }
    expect(sql).not.toMatch(/grant[^;]*to anon/i);
  });
  it("Google com callback e erro honesto; alerta tela cheia com som/vibracao", () => {
    expect(read("src/components/auth/GoogleButton.tsx")).toContain("signInWithOAuth");
    expect(read("src/app/auth/callback/route.ts")).toContain("exchangeCodeForSession");
    const alert = read("src/modules/team/components/AssignmentAlert.tsx");
    expect(alert).toContain("vibrate");
    expect(alert).toContain("alertdialog");
    expect(alert).toContain("não bloqueia outros aplicativos");
  });
});
