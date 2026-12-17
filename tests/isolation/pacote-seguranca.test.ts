import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  RATE_LIMITS,
  checkRateLimit,
  clientIpFromHeaders,
  resetRateLimitsForTests,
} from "@/lib/security/rate-limit";
import { TURNSTILE_MESSAGE, verifyTurnstileToken } from "@/lib/security/turnstile";
import {
  captureEvent,
  isAnalyticsEnabled,
  posthogConfig,
  sanitizeErrorMessage,
  sanitizePath,
} from "@/modules/analytics/client";

/**
 * Frente B — PostHog opcional + Turnstile opcional + rate limit.
 * Sem chave: comportamento atual, nada fingido, nenhum script externo.
 * Com chave: verificação no servidor, token de uso único nunca
 * repassado ao Supabase, analytics sem dado pessoal.
 */
const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

beforeEach(() => resetRateLimitsForTests());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("rate limit — janela deslizante em memória", () => {
  it("permite até o limite e barra o próximo com retryAfterSeconds", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit("k", 3, 60_000, t0 + i * 1000).allowed).toBe(true);
    }
    const blocked = checkRateLimit("k", 3, 60_000, t0 + 3_000);
    expect(blocked.allowed).toBe(false);
    // Libera quando a tentativa mais antiga sai da janela (t0 + 60s).
    expect(blocked.retryAfterSeconds).toBe(57);
  });

  it("janela desliza: tentativa antiga expira e libera de novo", () => {
    const t0 = 1_000_000;
    checkRateLimit("k", 2, 60_000, t0);
    checkRateLimit("k", 2, 60_000, t0 + 30_000);
    expect(checkRateLimit("k", 2, 60_000, t0 + 31_000).allowed).toBe(false);
    expect(checkRateLimit("k", 2, 60_000, t0 + 60_001).allowed).toBe(true);
  });

  it("tentativa barrada não prorroga o bloqueio", () => {
    const t0 = 1_000_000;
    checkRateLimit("k", 1, 60_000, t0);
    expect(checkRateLimit("k", 1, 60_000, t0 + 50_000).allowed).toBe(false);
    // Se a barrada contasse, aqui ainda estaria bloqueado.
    expect(checkRateLimit("k", 1, 60_000, t0 + 60_001).allowed).toBe(true);
  });

  it("chaves são independentes (escopo/IP não vazam um para o outro)", () => {
    checkRateLimit("login:1.1.1.1", 1, 60_000, 0);
    expect(checkRateLimit("login:1.1.1.1", 1, 60_000, 1).allowed).toBe(false);
    expect(checkRateLimit("login:2.2.2.2", 1, 60_000, 1).allowed).toBe(true);
    expect(checkRateLimit("signup:1.1.1.1", 1, 60_000, 1).allowed).toBe(true);
  });

  it("limites escolhidos: login 20, signup 10, forgot 5, lead 8, orders 60 (10min)", () => {
    expect(RATE_LIMITS.login).toEqual({ limit: 20, windowMs: 600_000 });
    expect(RATE_LIMITS.signup).toEqual({ limit: 10, windowMs: 600_000 });
    expect(RATE_LIMITS.forgotPassword).toEqual({ limit: 5, windowMs: 600_000 });
    expect(RATE_LIMITS.lead).toEqual({ limit: 8, windowMs: 600_000 });
    expect(RATE_LIMITS.orders).toEqual({ limit: 60, windowMs: 600_000 });
  });

  it("clientIpFromHeaders: cf-connecting-ip primeiro, x-forwarded-for reserva, lixo vira sem-ip", () => {
    const h = (map: Record<string, string>) => ({ get: (n: string) => map[n] ?? null });
    expect(clientIpFromHeaders(h({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4" }))).toBe("203.0.113.7");
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" }))).toBe("198.51.100.2");
    expect(clientIpFromHeaders(h({ "cf-connecting-ip": "não-é-ip!!" }))).toBe("sem-ip");
    expect(clientIpFromHeaders(h({}))).toBe("sem-ip");
  });
});

describe("turnstile — verificação no servidor, opcional", () => {
  it("sem secret: desligado e ok (comportamento atual, nada fingido)", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const fetchImpl = vi.fn();
    await expect(verifyTurnstileToken("qualquer", "1.2.3.4", fetchImpl as never)).resolves.toEqual({
      configured: false,
      ok: true,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("com secret e token válido: POST siteverify com secret/response/remoteip", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ success: true }) }));
    const result = await verifyTurnstileToken("tok-123", "203.0.113.7", fetchImpl as never, {
      secret: "segredo-teste",
    });
    expect(result).toEqual({ configured: true, ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toContain("challenges.cloudflare.com/turnstile/v0/siteverify");
    const body = new URLSearchParams(init.body);
    expect(body.get("secret")).toBe("segredo-teste");
    expect(body.get("response")).toBe("tok-123");
    expect(body.get("remoteip")).toBe("203.0.113.7");
  });

  it("com secret e sem token: barra sem chamar a Cloudflare", async () => {
    const fetchImpl = vi.fn();
    const result = await verifyTurnstileToken("", "1.2.3.4", fetchImpl as never, { secret: "s" });
    expect(result).toEqual({ configured: true, ok: false, reason: "missing-token" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("token recusado pela Cloudflare: ok false com código, sem vazar token/secret", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ success: false, "error-codes": ["timeout-or-duplicate"] }),
    }));
    const result = await verifyTurnstileToken("tok-secreto", "1.2.3.4", fetchImpl as never, {
      secret: "segredo-teste",
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("timeout-or-duplicate");
    expect(JSON.stringify(result)).not.toContain("tok-secreto");
    expect(JSON.stringify(result)).not.toContain("segredo-teste");
  });

  it("falha de rede e timeout: fechado (ok false), nunca liberado", async () => {
    const network = vi.fn(async () => {
      throw new Error("rede caiu");
    });
    await expect(
      verifyTurnstileToken("t", "1.2.3.4", network as never, { secret: "s" }),
    ).resolves.toMatchObject({ configured: true, ok: false, reason: "network" });

    const hanging = vi.fn(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => {
            const error = new Error("abortado");
            error.name = "AbortError";
            reject(error);
          });
        }),
    );
    await expect(
      verifyTurnstileToken("t", "1.2.3.4", hanging as never, { secret: "s", timeoutMs: 10 }),
    ).resolves.toMatchObject({ configured: true, ok: false, reason: "timeout" });
  });

  it("mensagem para a pessoa é clara em pt-BR", () => {
    expect(TURNSTILE_MESSAGE).toBe("Confirme que você não é um robô e tente de novo.");
  });
});

describe("analytics PostHog leve — opcional, sem SDK, sem dado pessoal", () => {
  it("sem chave: desligado, captureEvent não chama fetch", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
    expect(isAnalyticsEnabled()).toBe(false);
    expect(posthogConfig()).toBeNull();
    const fetchImpl = vi.fn();
    await expect(captureEvent("home_viewed", {}, fetchImpl as never)).resolves.toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("host padrão é us.i.posthog.com e host inválido desliga", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_teste");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "");
    expect(posthogConfig()).toEqual({ key: "phc_teste", host: "https://us.i.posthog.com" });
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "não é url");
    expect(posthogConfig()).toBeNull();
  });

  it("com chave: POST /capture/ com distinct_id anônimo da sessionStorage e path seguro", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_teste");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://us.i.posthog.com");
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      location: { pathname: "/pedido/token-super-secreto-123456" },
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
    });
    const fetchImpl = vi.fn(async () => ({ ok: true }));
    await expect(
      captureEvent("lead_submitted", { plano: "grow", email: "maria@exemplo.com" }, fetchImpl as never),
    ).resolves.toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toBe("https://us.i.posthog.com/capture/");
    const payload = JSON.parse(init.body) as {
      api_key: string;
      event: string;
      properties: Record<string, unknown>;
    };
    expect(payload.event).toBe("lead_submitted");
    expect(payload.properties.plano).toBe("grow");
    expect(payload.properties.email).toBeUndefined();
    expect(payload.properties.path).toBe("/pedido/:token");
    expect(String(payload.properties.distinct_id)).not.toContain("@");
    expect(JSON.stringify(payload)).not.toContain("token-super-secreto");
    expect(JSON.stringify(payload)).not.toContain("maria@exemplo.com");
  });

  it("sanitizePath remove query e tokens, mantém slug normal", () => {
    expect(sanitizePath("/pedido/abc123?mesa=1")).toBe("/pedido/:token");
    expect(sanitizePath("/convite/xyz789")).toBe("/convite/:token");
    expect(sanitizePath("/menu/cantina-teste?qr=SEGREDO")).toBe("/menu/cantina-teste");
    expect(sanitizePath("/manager/login?returnTo=/manager")).toBe("/manager/login");
    expect(sanitizePath("/algo/550e8400-e29b-41d4-a716-446655440000")).toBe("/algo/:id");
    expect(sanitizePath("/")).toBe("/");
  });

  it("sanitizeErrorMessage remove query, e-mail, token e trunca", () => {
    const dirty =
      "Falha em /pedido/tokensecreto123456?qr=abc para maria@exemplo.com " + "x".repeat(300);
    const clean = sanitizeErrorMessage(dirty);
    expect(clean).toContain("/pedido/:token");
    expect(clean).not.toContain("tokensecreto");
    expect(clean).not.toContain("maria@exemplo.com");
    expect(clean).not.toContain("qr=abc");
    expect(clean.length).toBeLessThanOrEqual(200);
  });
});

describe("integração (estático) — widget só com env, verificação nas actions", () => {
  it("widget não renderiza nem carrega script sem NEXT_PUBLIC_TURNSTILE_SITE_KEY", () => {
    const widget = read("src/components/security/TurnstileWidget.tsx");
    expect(widget).toContain("NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    expect(widget).toContain("if (!siteKey) return null");
    expect(widget).toContain("challenges.cloudflare.com/turnstile/v0/api.js");
    expect(widget).toContain('name="cf-turnstile-response"');
  });

  it("widget presente nos 8 formulários pedidos", () => {
    for (const file of [
      "src/app/HomeLeadForm.tsx",
      "src/app/manager/login/page.tsx",
      "src/app/master/login/page.tsx",
      "src/app/manager/signup/page.tsx",
      "src/app/cliente/login/page.tsx",
      "src/app/cliente/cadastro/page.tsx",
      "src/app/convite/[token]/page.tsx",
      "src/app/auth/forgot-password/page.tsx",
    ]) {
      expect(read(file), file).toContain("<TurnstileWidget");
    }
  });

  it("actions verificam no servidor (rate limit + turnstile) com os limites certos", () => {
    expect(read("src/app/home-lead-actions.ts")).toContain('guardFormRequest(formData, "lead-home", RATE_LIMITS.lead)');
    expect(read("src/app/manager/login/actions.ts")).toContain("RATE_LIMITS.login");
    expect(read("src/app/master/login/actions.ts")).toContain("RATE_LIMITS.login");
    expect(read("src/app/manager/signup/actions.ts")).toContain("RATE_LIMITS.signup");
    expect(read("src/app/cliente/actions.ts")).toContain("RATE_LIMITS.signup");
    expect(read("src/app/cliente/actions.ts")).toContain("RATE_LIMITS.login");
    expect(read("src/app/convite/[token]/actions.ts")).toContain("RATE_LIMITS.signup");
  });

  it("token do Turnstile não é repassado ao Supabase (uso único, verificado na app)", () => {
    for (const file of [
      "src/app/manager/login/actions.ts",
      "src/app/master/login/actions.ts",
      "src/app/manager/signup/actions.ts",
      "src/app/cliente/actions.ts",
      "src/app/convite/[token]/actions.ts",
      "src/app/api/auth/forgot-password/route.ts",
    ]) {
      expect(read(file), file).not.toContain("captchaToken");
    }
    expect(read("src/lib/security/turnstile.ts")).toContain("uso único");
  });

  it("forgot-password: rota edge com rate limit, turnstile, resposta genérica e sem open redirect", () => {
    const route = read("src/app/api/auth/forgot-password/route.ts");
    expect(route).toContain('export const runtime = "edge"');
    expect(route).toContain("RATE_LIMITS.forgotPassword");
    expect(route).toContain("verifyTurnstileToken");
    expect(route).toContain("resetPasswordForEmail");
    expect(route).toContain("sanitizePostResetPath");
    expect(route).toContain("buildResetRedirectUrl");
    expect(route).toContain("NEXT_PUBLIC_SITE_URL");
    expect(route).toContain("Se esse e-mail tiver conta");
    expect(route).not.toContain("SERVICE_ROLE");
    const page = read("src/app/auth/forgot-password/page.tsx");
    expect(page).toContain('fetch("/api/auth/forgot-password"');
    expect(page).not.toContain("resetPasswordForEmail");
  });

  it("POST /api/orders: 429 pt-BR com Retry-After, idempotência preservada", () => {
    const route = read("src/app/api/orders/route.ts");
    expect(route).toContain("RATE_LIMITS.orders");
    expect(route).toContain("status: 429");
    expect(route).toContain('"Retry-After"');
    expect(route).toContain("idempotencyKey");
  });

  it("analytics montado só na home via HomeLeadForm, eventos nomeados, sem autocapture/replay", () => {
    const form = read("src/app/HomeLeadForm.tsx");
    expect(form).toContain("<AnalyticsHome />");
    expect(form).toContain("captureLeadSubmitted(plano)");
    const client = read("src/modules/analytics/client.ts");
    expect(client).toContain('captureEvent("home_viewed")');
    expect(client).toContain('captureEvent("lead_submitted"');
    expect(client).toContain("sessionStorage");
    expect(client).not.toContain("$autocapture");
    expect(client).not.toContain("session_recording");
    expect(client).not.toContain("posthog-js");
  });
});
