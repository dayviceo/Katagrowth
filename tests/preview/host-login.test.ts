import { describe, expect, it } from "vitest";
import { isPreviewHost, previewRedirectPath } from "@/modules/preview/host";
import { validateManagerReturnTo } from "@/lib/auth/manager";
describe("preview host + retorno login", () => {
  it("host preview redireciona rotas antigas", () => {
    expect(previewRedirectPath("sprint1-preview.katagrowth.pages.dev", "/manager")).toBe("/preview/manager");
    expect(previewRedirectPath("sprint1-preview.katagrowth.pages.dev", "/")).toBe("/preview/menu/cantina-teste");
    expect(previewRedirectPath("sprint1-preview.katagrowth.pages.dev", "/menu/cantina-teste")).toBe("/preview/menu/cantina-teste");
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
