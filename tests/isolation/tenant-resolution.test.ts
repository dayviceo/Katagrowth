import { describe, expect, it } from "vitest";
import { parsePlatformHost, tenantSubdomain } from "@/lib/tenancy/resolve-tenant";

describe("tenant resolution (D4: katagrowth.com.br)", () => {
  it("resolve subdominio do restaurante", () => {
    expect(parsePlatformHost("restaurante.katagrowth.com.br")).toEqual({ kind: "tenant-subdomain", slug: "restaurante" });
  });
  it("resolve dominio da plataforma", () => {
    expect(parsePlatformHost("katagrowth.com.br")).toEqual({ kind: "platform" });
  });
  it("rejeita host desconhecido e slug invalido", () => {
    expect(parsePlatformHost("evil.com")).toEqual({ kind: "unknown" });
    expect(parsePlatformHost("a.b.katagrowth.com.br")).toEqual({ kind: "unknown" });
    expect(parsePlatformHost("")).toEqual({ kind: "unknown" });
  });
  it("gera subdominio do tenant", () => {
    expect(tenantSubdomain("restaurante")).toBe("restaurante.katagrowth.com.br");
  });
});
