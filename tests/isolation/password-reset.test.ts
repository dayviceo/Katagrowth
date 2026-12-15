import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  buildResetRedirectUrl,
  sanitizePostResetPath,
  validateNewPassword,
} from "@/lib/auth/password-reset";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Recuperacao de senha - regras puras (correcao 2026-12-14)", () => {
  it("destino pos-reset so aceita login interno conhecido", () => {
    expect(sanitizePostResetPath("/manager/login")).toBe("/manager/login");
    expect(sanitizePostResetPath("/master/login?message=x")).toBe("/master/login");
    expect(sanitizePostResetPath("https://evil.example/phish")).toBe("/manager/login");
    expect(sanitizePostResetPath("//evil.example")).toBe("/manager/login");
    expect(sanitizePostResetPath(null)).toBe("/manager/login");
    expect(sanitizePostResetPath(undefined)).toBe("/manager/login");
  });

  it("redirectTo do e-mail usa a origem real e a rota do app, nunca localhost fixo", () => {
    expect(buildResetRedirectUrl("https://katagrowth.pages.dev/")).toBe(
      "https://katagrowth.pages.dev/auth/reset-password",
    );
    expect(buildResetRedirectUrl("https://katagrowth.pages.dev")).not.toContain("localhost");
  });

  it("senha nova exige minimo e confirmacao igual", () => {
    expect(validateNewPassword("curta", "curta").ok).toBe(false);
    expect(validateNewPassword("senha-boacurta1", "outra-senha").ok).toBe(false);
    expect(validateNewPassword("senha-boacurta1", "senha-boacurta1").ok).toBe(true);
  });
});

describe("Recuperacao de senha - estrutura (estatico)", () => {
  it("telas existem fora dos grupos com portao (sem loop de login)", () => {
    expect(existsSync(path.join(root, "src/app/auth/forgot-password/page.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/auth/reset-password/page.tsx"))).toBe(true);
  });

  it("login do Manager e do Master ligam para Esqueci minha senha", () => {
    expect(read("src/app/manager/login/page.tsx")).toContain("/auth/forgot-password?next=/manager/login");
    expect(read("src/app/master/login/page.tsx")).toContain("/auth/forgot-password?next=/master/login");
  });

  it("fluxo usa so anon key no navegador e nao expoe service_role", () => {
    for (const p of ["src/app/auth/forgot-password/page.tsx", "src/app/auth/reset-password/page.tsx"]) {
      const src = read(p);
      expect(src).toContain("createClient");
      expect(src).not.toContain("SERVICE_ROLE");
      expect(src).not.toContain("localhost");
    }
    expect(read("src/app/auth/reset-password/page.tsx")).toContain("PASSWORD_RECOVERY");
    expect(read("src/app/auth/reset-password/page.tsx")).toContain("updateUser");
  });
});
