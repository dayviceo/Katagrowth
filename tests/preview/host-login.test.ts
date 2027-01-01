import { describe, expect, it } from "vitest";
import { isPreviewHost, previewRedirectPath } from "@/modules/preview/host";
import { validateManagerReturnTo } from "@/lib/auth/manager";
describe("preview host + retorno login", () => {
  it("host preview redireciona rotas antigas", () => {
    expect(previewRedirectPath("sprint1-preview.katagrowth.pages.dev", "/manager")).toBe("/preview/manager");
    expect(previewRedirectPath("sprint1-preview.katagrowth.pages.dev", "/")).toBe("/preview/menu/cantina-teste");
    expect(previewRedirectPath("sprint1-preview.katagrowth.pages.dev", "/menu/cantina-teste")).toBe("/preview/menu/cantina-teste");
  });
  it("todas as telas antigas caem na tela equivalente do dono novo", () => {
    const h="sprint1-preview.katagrowth.pages.dev";
    expect(previewRedirectPath(h,"/manager/finance")).toBe("/preview/manager?tela=dinheiro");
    expect(previewRedirectPath(h,"/manager/customers")).toBe("/preview/manager?tela=clientes");
    expect(previewRedirectPath(h,"/manager/catalog")).toBe("/preview/manager?tela=pratos");
    expect(previewRedirectPath(h,"/manager/qr")).toBe("/preview/manager?tela=qr");
    expect(previewRedirectPath(h,"/manager/team")).toBe("/preview/manager?tela=equipe");
    expect(previewRedirectPath(h,"/manager/settings")).toBe("/preview/manager?tela=config");
  });
  it("producao intocada", () => {
    expect(isPreviewHost("katagrowth.pages.dev")).toBe(false);
    expect(previewRedirectPath("katagrowth.pages.dev", "/manager")).toBeNull();
  });
  it("returnTo preview preservado, externo recusado", () => {
    expect(validateManagerReturnTo("/preview/manager")).toBe("/preview/manager");
    expect(validateManagerReturnTo("//evil.com/preview/manager")).toBeNull();
    expect(validateManagerReturnTo("/preview/menu/cantina-teste")).toBeNull();
  });
});
describe("sem loop de redirect (ERR_TOO_MANY_REDIRECTS 2026-12-31)", () => {
  const h = "sprint1-preview.katagrowth.pages.dev";
  it("rotas de auth nunca sao redirecionadas pelo host preview", () => {
    for (const p of ["/manager/login", "/manager/signup", "/manager/suspended", "/auth/callback", "/auth/forgot-password", "/auth/reset-password", "/cliente/login", "/master/login"])
      expect(previewRedirectPath(h, p), p).toBeNull();
  });
  it("downloads e rota desconhecida nao entram no redirect em massa", () => {
    expect(previewRedirectPath(h, "/manager/finance/export")).toBeNull();
    expect(previewRedirectPath(h, "/manager/rota-que-nao-existe")).toBeNull();
    expect(previewRedirectPath(h, "/manager/catalog/products/abc")).toBe("/preview/manager?tela=pratos");
  });
  it("nenhum destino redireciona de novo (cadeia termina em 1 salto)", () => {
    const starts = ["/", "/manager", "/manager/orders", "/manager/finance", "/manager/customers", "/manager/catalog", "/manager/qr", "/manager/team", "/manager/settings", "/manager/notifications", "/manager/kitchen", "/manager/waiter", "/manager/courier", "/menu/cantina-teste"];
    for (const s of starts) {
      const dest = previewRedirectPath(h, s);
      expect(dest, s).not.toBeNull();
      expect(previewRedirectPath(h, dest!.split("?")[0]), `${s} -> ${dest}`).toBeNull();
    }
  });
  it("cadeia deslogado termina no login, sem ciclo", () => {
    // /manager -> /preview/manager -> guarda manda /manager/login -> fica (null)
    expect(previewRedirectPath(h, "/manager")).toBe("/preview/manager");
    expect(previewRedirectPath(h, "/preview/manager")).toBeNull();
    expect(previewRedirectPath(h, "/manager/login")).toBeNull();
  });
});
