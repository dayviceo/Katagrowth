import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { TYPOGRAPHY_LABELS, WEEKDAY_LABELS } from "@/modules/branding/schemas";
import { WEEKDAY_LABELS_FULL } from "@/modules/team/schedule";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

/**
 * Correção UX Identidade — upload/cores + varredura (2026-12-16,
 * screenshots do celular): input de arquivo nativo truncado e jargão
 * ("bucket product-images") na tela do dono. Testes estáticos travam
 * a linguagem do dono e o controle de upload acessível; o visual
 * final é o teste no celular dele.
 */

const identityPage = read("src/app/(manager)/manager/identity/page.tsx");
const productPage = read("src/app/(manager)/manager/catalog/products/[id]/page.tsx");
const uploadField = read("src/modules/branding/components/ImageUploadField.tsx");

describe("identidade — linguagem do dono, sem jargão", () => {
  it("nenhum 'bucket'/'Supabase'/'Storage' na tela de identidade", () => {
    expect(identityPage).not.toMatch(/bucket/i);
    // Import "@/lib/supabase/server" não é texto de tela; o jargão
    // visível ("no Supabase", "em Storage") é que não pode voltar.
    expect(identityPage).not.toContain("no Supabase");
    expect(identityPage).not.toContain("em Storage");
  });
  it("explica onde a imagem aparece e o formato/tamanho", () => {
    expect(identityPage).toContain("aparecem no topo do seu cardápio público");
    expect(identityPage).toContain("JPG, PNG ou WebP, até 5 MB");
  });
  it("erro de envio em linguagem do dono (identidade e produto)", () => {
    expect(identityPage).toContain("Não foi possível enviar a imagem agora");
    expect(productPage).not.toMatch(/bucket/i);
    expect(productPage).toContain("Não foi possível enviar a imagem agora");
  });
});

describe("controle de upload acessível (sem input nativo truncado)", () => {
  it("identidade usa o controle bonito para logo e banner", () => {
    expect(identityPage).toContain('ariaLabel="Escolher imagem da logo"');
    expect(identityPage).toContain('ariaLabel="Escolher imagem do banner"');
    expect(identityPage).not.toContain('type="file"');
    expect(productPage).not.toContain('type="file"');
  });
  it("botão claro, nome do arquivo inteiro e alvo >= 44px", () => {
    expect(uploadField).toContain("Escolher imagem");
    expect(uploadField).toContain("Imagem escolhida:");
    expect(uploadField).toContain("Nenhuma imagem escolhida ainda.");
    expect(uploadField).toContain("break-all");
    expect(uploadField).toContain("min-h-11");
    expect(uploadField).toContain("aria-live");
    expect(uploadField).toContain("aria-label={ariaLabel}");
    expect(uploadField).toContain("peer-focus-visible:ring-2");
  });
  it("preserva o contrato do formulário: name, required, accept", () => {
    expect(uploadField).toContain('name="file"');
    expect(uploadField).toContain('type="file"');
    expect(uploadField).toContain("required");
    expect(uploadField).toContain('accept="image/jpeg,image/png,image/webp"');
    // Actions e limite de 5 MB do servidor intactos.
    const actions = read("src/app/(manager)/manager/identity/actions.ts");
    expect(actions).toContain("5 * 1024 * 1024");
    expect(actions).toContain("uploadLogoAction");
    expect(actions).toContain("uploadBannerAction");
    expect(identityPage).toContain("action={uploadLogoAction}");
    expect(identityPage).toContain("action={uploadBannerAction}");
    expect(identityPage).toContain("Enviar logo");
    expect(identityPage).toContain("Enviar banner");
  });
});

describe("acentos visíveis (identidade + varredura do menu Mais)", () => {
  it("tipografia acentuada", () => {
    expect(TYPOGRAPHY_LABELS.system).toBe("Padrão do sistema");
    expect(TYPOGRAPHY_LABELS.rounded).toBe("Arredondada (amigável)");
  });
  it("dias da semana acentuados (configurações e equipe)", () => {
    expect(WEEKDAY_LABELS.ter).toBe("Terça");
    expect(WEEKDAY_LABELS.sab).toBe("Sábado");
    expect(WEEKDAY_LABELS_FULL).toContain("Terça");
    expect(WEEKDAY_LABELS_FULL).toContain("Sábado");
  });
});
