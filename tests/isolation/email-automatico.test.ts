/**
 * E-mail automatico gratuito (Brevo) - 2026-12-16.
 * Pedido do Dayvidson: resolver envio automatico ignorando opcao paga.
 * WhatsApp automatico e SMS automatico NAO sao ligados (oficial pago /
 * nao oficial viola termos; SMS gratuito confiavel nao existe).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  buildInviteAcceptedEmail,
  buildInviteEmail,
  emailConfigured,
  parseEmailFrom,
  sendEmailViaBrevo,
} from "@/modules/email/brevo";
import { sendInviteAutomatically } from "@/modules/team/invite";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const CONFIGURED = { BREVO_API_KEY: "chave-de-teste", EMAIL_FROM: "KataGrowth <convites@exemplo.com.br>" };

describe("montagem do e-mail de convite", () => {
  it("pt-BR com restaurante, funcao, link e validade; HTML escapado", () => {
    const email = buildInviteEmail({
      employeeName: "Maria <script>",
      restaurantName: "Cantina Teste",
      roleLabel: "Garcom",
      url: "https://katagrowth.pages.dev/convite/abc123",
      expiresAt: "2026-12-23T12:00:00.000Z",
    });
    expect(email.subject).toContain("Cantina Teste");
    expect(email.textContent).toContain("Garcom");
    expect(email.textContent).toContain("https://katagrowth.pages.dev/convite/abc123");
    expect(email.textContent).toContain("23/12/2026");
    expect(email.htmlContent).toContain("Maria &lt;script&gt;");
    expect(email.htmlContent).not.toContain("<script>");
  });

  it("aviso de convite aceito para o dono", () => {
    const email = buildInviteAcceptedEmail({
      employeeName: "Maria",
      restaurantName: "Cantina Teste",
      roleLabel: "Garcom",
    });
    expect(email.subject).toMatch(/Convite aceito/);
    expect(email.textContent).toContain("Maria");
    expect(email.textContent).toContain("Garcom");
  });

  it("EMAIL_FROM com nome, so e-mail e invalido", () => {
    expect(parseEmailFrom("KataGrowth <a@b.com>")).toEqual({ name: "KataGrowth", email: "a@b.com" });
    expect(parseEmailFrom("a@b.com")).toEqual({ name: "KataGrowth", email: "a@b.com" });
    expect(parseEmailFrom("nao-e-email")).toBeNull();
    expect(parseEmailFrom("")).toBeNull();
    expect(emailConfigured(CONFIGURED)).toBe(true);
    expect(emailConfigured({ BREVO_API_KEY: "x" })).toBe(false);
    expect(emailConfigured({})).toBe(false);
  });
});

describe("envio via Brevo (fetch injetado, sem rede real)", () => {
  it("sem chave nao envia nem finge: not_configured e fetch nao chamado", async () => {
    const fetchFn = vi.fn();
    const result = await sendInviteAutomatically(
      { channel: "email", to: "maria@email.com", url: "https://x/convite/1" },
      { env: {}, fetchFn: fetchFn as unknown as typeof fetch },
    );
    expect(result.sent).toBe(false);
    expect(result.status).toBe("not_configured");
    expect(result.reason).toMatch(/E-mail automático desligado/);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("SMS nunca envia: sem opcao gratuita confiavel", async () => {
    const fetchFn = vi.fn();
    const result = await sendInviteAutomatically(
      { channel: "sms", to: "47999991234", url: "https://x/convite/1" },
      { env: CONFIGURED, fetchFn: fetchFn as unknown as typeof fetch },
    );
    expect(result.sent).toBe(false);
    expect(result.reason).toMatch(/pago/);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("sucesso registra messageId e chama o endpoint certo com api-key", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ messageId: "<abc@brevo>" }), { status: 201 }),
    );
    const result = await sendInviteAutomatically(
      {
        channel: "email",
        to: "maria@email.com",
        url: "https://katagrowth.pages.dev/convite/abc",
        employeeName: "Maria",
        restaurantName: "Cantina Teste",
        roleLabel: "Garcom",
      },
      { env: CONFIGURED, fetchFn: fetchFn as unknown as typeof fetch },
    );
    expect(result.sent).toBe(true);
    expect(result.status).toBe("sent");
    expect(result.messageId).toBe("<abc@brevo>");
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect((init.headers as Record<string, string>)["api-key"]).toBe("chave-de-teste");
    const body = JSON.parse(String(init.body));
    expect(body.sender).toEqual({ name: "KataGrowth", email: "convites@exemplo.com.br" });
    expect(body.to).toEqual([{ email: "maria@email.com", name: "Maria" }]);
    expect(body.htmlContent).toContain("/convite/abc");
    expect(body.textContent).toContain("/convite/abc");
  });

  it("falha da API nao lanca nem quebra o convite: failed com motivo", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ code: "invalid_parameter", message: "sender not valid" }), {
        status: 400,
      }),
    );
    const result = await sendEmailViaBrevo(
      { to: { email: "maria@email.com" }, subject: "s", htmlContent: "<p>x</p>", textContent: "x" },
      { env: CONFIGURED, fetchFn: fetchFn as unknown as typeof fetch },
    );
    expect(result.status).toBe("failed");
    expect(result.reason).toMatch(/recusou o envio/);
    expect(result.reason).not.toContain("chave-de-teste");
  });

  it("falha de rede vira failed, nunca excecao", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("network down");
    });
    const result = await sendEmailViaBrevo(
      { to: { email: "maria@email.com" }, subject: "s", htmlContent: "<p>x</p>", textContent: "x" },
      { env: CONFIGURED, fetchFn: fetchFn as unknown as typeof fetch },
    );
    expect(result.status).toBe("failed");
    expect(result.reason).toMatch(/link ou WhatsApp/);
  });
});

describe("integracao na tela Equipe (estatico)", () => {
  it("actions tentam e-mail, registram auditoria e nao bloqueiam", () => {
    const actions = read("src/app/(manager)/manager/team/actions.ts");
    expect(actions).toContain("tryInviteEmail");
    expect(actions).toContain("team.invite.email_");
    expect(actions).toContain("email_status");
  });

  it("pagina mostra ligado/desligado e ultimo resultado", () => {
    const page = read("src/app/(manager)/manager/team/page.tsx");
    expect(page).toContain("emailConfigured");
    expect(page).toContain("E-mail automático do convite: ligado");
    expect(page).toContain("E-mail automático do convite: desligado");
    expect(page).toContain("emailNotes");
  });

  it(".env.example so com nomes, sem chave real", () => {
    const env = read(".env.example");
    expect(env).toContain("BREVO_API_KEY=");
    expect(env).toContain("EMAIL_FROM=");
    expect(env).not.toMatch(/xkeysib-/);
  });
});
