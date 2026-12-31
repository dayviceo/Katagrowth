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
