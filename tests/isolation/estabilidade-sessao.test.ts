import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import {
  classifyAuthError,
  classifyManagerSessionState,
  managerLoginRedirectPath,
  validateManagerReturnTo,
  type ManagerSession,
} from "@/lib/auth/manager";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

function fakeManager(status: string): ManagerSession {
  return { tenant: { status } } as unknown as ManagerSession;
}

describe("Estabilidade P0-3 — classificacao do estado da sessao", () => {
  it("sem configuracao = config", () => {
    expect(classifyManagerSessionState({ configured: false })).toEqual({ kind: "config" });
  });

  it("sem login = no-session (nunca notenant)", () => {
    expect(classifyManagerSessionState({ configured: true, auth: "no-session" })).toEqual({
      kind: "no-session",
    });
  });

  it("erro de auth/rede = transient, nunca no-tenant", () => {
    expect(classifyManagerSessionState({ configured: true, auth: "error" }).kind).toBe("transient");
  });

  it("erro de consulta (members/tenant/profile) = transient com e-mail, nunca no-tenant", () => {
    const state = classifyManagerSessionState({
      configured: true,
      auth: "ok",
      email: "dono@restaurante.com.br",
      queryError: true,
    });
    expect(state).toEqual({ kind: "transient", email: "dono@restaurante.com.br" });
  });

  it("consulta respondeu e nao ha vinculo = no-tenant com o e-mail logado", () => {
    const state = classifyManagerSessionState({
      configured: true,
      auth: "ok",
      email: "errada@gmail.com",
      queryError: false,
      manager: null,
    });
    expect(state).toEqual({ kind: "no-tenant", email: "errada@gmail.com" });
  });

  it("vinculo + tenant liberado = ok; suspenso/cancelado = blocked", () => {
    const base = { configured: true, auth: "ok", email: "dono@x.com", queryError: false } as const;
    expect(classifyManagerSessionState({ ...base, manager: fakeManager("active") }).kind).toBe("ok");
    expect(classifyManagerSessionState({ ...base, manager: fakeManager("trial") }).kind).toBe("ok");
    expect(classifyManagerSessionState({ ...base, manager: fakeManager("suspended") }).kind).toBe("blocked");
    expect(classifyManagerSessionState({ ...base, manager: fakeManager("cancelled") }).kind).toBe("blocked");
  });

  it("classifyAuthError: sessao ausente/invalida x falha temporaria", () => {
    expect(classifyAuthError({ name: "AuthSessionMissingError", message: "Auth session missing!" })).toBe("no-session");
    expect(classifyAuthError({ message: "Invalid JWT", status: 401 })).toBe("no-session");
    expect(classifyAuthError({ message: "JWT expired" })).toBe("no-session");
    expect(classifyAuthError({ message: "fetch failed" })).toBe("transient");
    expect(classifyAuthError({ message: "Too many requests", status: 429 })).toBe("transient");
    expect(classifyAuthError({ message: "Internal server error", status: 500 })).toBe("transient");
    expect(classifyAuthError(null)).toBe("transient");
  });
});

describe("Estabilidade P0-3 — returnTo validado (so caminho interno /manager)", () => {
  it("aceita telas do painel, com query", () => {
    expect(validateManagerReturnTo("/manager")).toBe("/manager");
    expect(validateManagerReturnTo("/manager/kitchen")).toBe("/manager/kitchen");
    expect(validateManagerReturnTo("/manager/orders?filtro=abertos")).toBe("/manager/orders?filtro=abertos");
    expect(validateManagerReturnTo(encodeURIComponent("/manager/kitchen"))).toBe("/manager/kitchen");
  });

  it("rejeita externo, protocol-relative, barra invertida e outras areas", () => {
    expect(validateManagerReturnTo("https://evil.com/manager")).toBeNull();
    expect(validateManagerReturnTo("//evil.com/manager")).toBeNull();
    expect(validateManagerReturnTo("/\\evil.com")).toBeNull();
    expect(validateManagerReturnTo("/menu/cantina")).toBeNull();
    expect(validateManagerReturnTo("/master")).toBeNull();
    expect(validateManagerReturnTo("manager/kitchen")).toBeNull();
    expect(validateManagerReturnTo("")).toBeNull();
    expect(validateManagerReturnTo(null)).toBeNull();
    expect(validateManagerReturnTo(undefined)).toBeNull();
    expect(validateManagerReturnTo(42)).toBeNull();
  });

  it("rejeita a propria tela de login/cadastro (loop) e valor gigante", () => {
    expect(validateManagerReturnTo("/manager/login")).toBeNull();
    expect(validateManagerReturnTo("/manager/login?error=session")).toBeNull();
    expect(validateManagerReturnTo("/manager/signup")).toBeNull();
    expect(validateManagerReturnTo(`/manager/${"a".repeat(600)}`)).toBeNull();
  });
});

describe("Estabilidade P0-3 — destino do portao por estado", () => {
  it("ok entra (null); blocked vai para suspenso", () => {
    expect(managerLoginRedirectPath({ kind: "ok", manager: fakeManager("active") }, "/manager/kitchen")).toBeNull();
    expect(managerLoginRedirectPath({ kind: "blocked", manager: fakeManager("suspended") })).toBe("/manager/suspended");
  });

  it("no-session/transient/config preservam returnTo validado", () => {
    expect(managerLoginRedirectPath({ kind: "no-session" }, "/manager/kitchen")).toBe(
      "/manager/login?error=session&returnTo=%2Fmanager%2Fkitchen",
    );
    expect(managerLoginRedirectPath({ kind: "transient", email: "dono@x.com" }, "/manager/orders")).toBe(
      "/manager/login?error=transient&returnTo=%2Fmanager%2Forders",
    );
    expect(managerLoginRedirectPath({ kind: "config" })).toBe("/manager/login?error=config");
  });

  it("no-tenant leva o e-mail logado e o returnTo", () => {
    expect(managerLoginRedirectPath({ kind: "no-tenant", email: "errada@gmail.com" }, "/manager/kitchen")).toBe(
      "/manager/login?error=notenant&email=errada%40gmail.com&returnTo=%2Fmanager%2Fkitchen",
    );
  });

  it("returnTo invalido nao viaja para o login", () => {
    expect(managerLoginRedirectPath({ kind: "no-session" }, "https://evil.com")).toBe(
      "/manager/login?error=session",
    );
  });
});

describe("Estabilidade P0-2 — error boundaries por area", () => {
  const boundaries: Array<[string, string]> = [
    ["src/app/error.tsx", "Algo não carregou"],
    ["src/app/global-error.tsx", "Algo não carregou"],
    ["src/app/(manager)/error.tsx", "Voltar ao painel"],
    ["src/app/menu/[domain]/error.tsx", "O cardápio não carregou"],
    ["src/app/pedido/[token]/error.tsx", "Não conseguimos mostrar seu pedido"],
  ];

  it("todos os boundaries existem, sao client e usam o componente compartilhado", () => {
    for (const [file, marker] of boundaries) {
      expect(existsSync(path.join(root, file)), file).toBe(true);
      const src = read(file);
      expect(src, file).toContain('"use client"');
      expect(src, file).toContain("ErrorScreen");
      expect(src, file).toContain(marker);
      expect(src, file).not.toContain("Application error");
    }
  });

  it("global-error define html/body proprios", () => {
    const src = read("src/app/global-error.tsx");
    expect(src).toContain('<html lang="pt-BR">');
    expect(src).toContain("<body");
    expect(src).toContain("globals.css");
  });

  it("pedido volta ao cardapio salvo; menu deduz o cardapio da tela", () => {
    expect(read("src/app/pedido/[token]/error.tsx")).toContain("savedMenuBack");
    const screen = read("src/components/ErrorScreen.tsx");
    expect(screen).toContain("katagrowth-last-menu-");
    expect(screen).toContain("Voltar ao cardápio");
    expect(screen).toContain("Voltar ao painel");
    expect(screen).toContain("Voltar ao início");
  });

  it("componente compartilhado: tentar de novo (reset), log com digest, pt-BR sem jargao", () => {
    const screen = read("src/components/ErrorScreen.tsx");
    expect(screen).toContain("Tentar de novo");
    expect(screen).toContain("reset()");
    expect(screen).toContain("console.error");
    expect(screen).toContain("digest");
    expect(screen).not.toContain("Application error");
    expect(screen).not.toContain("client-side exception");
  });
});

describe("Estabilidade P0-3 — login diagnosticavel e cabecalho com e-mail", () => {
  it("login distingue sessao/sem vinculo/falha temporaria e mostra e-mail logado", () => {
    const page = read("src/app/manager/login/page.tsx");
    expect(page).toContain("getManagerSessionState");
    expect(page).toContain("Sua sessão terminou");
    expect(page).toContain("falha temporária");
    expect(page).toContain("Conta logada agora");
    expect(page).toContain("Trocar de conta");
    expect(page).toContain("switchManagerAccount");
    expect(page).toContain("Tentar de novo");
  });

  it("formulario e Google preservam o returnTo validado", () => {
    const page = read("src/app/manager/login/page.tsx");
    expect(page).toContain("validateManagerReturnTo");
    expect(page).toContain('<input type="hidden" name="returnTo"');
    expect(page).toContain("GoogleButton next={returnTo");
    const actions = read("src/app/manager/login/actions.ts");
    expect(actions).toContain('validateManagerReturnTo(formData.get("returnTo"))');
    expect(actions).toContain("switchManagerAccount");
    expect(actions).toContain("signOut");
  });

  it("callback do Google preserva o destino tambem em erro", () => {
    const callback = read("src/app/auth/callback/route.ts");
    expect(callback).toContain("next=${encodeURIComponent(next)}");
  });

  it("cabecalho do painel mostra o e-mail da conta atual", () => {
    const layout = read("src/app/(manager)/layout.tsx");
    expect(layout).toContain("manager.user.email");
  });

  it("getCurrentManager mantem compatibilidade (manager ou null)", () => {
    const manager = read("src/lib/auth/manager.ts");
    expect(manager).toContain("export async function getCurrentManager(): Promise<ManagerSession | null>");
    expect(manager).toContain("export async function getManagerSessionState(): Promise<ManagerSessionState>");
    expect(manager).toContain("export async function requireManager(returnTo?: string | null)");
  });
});
