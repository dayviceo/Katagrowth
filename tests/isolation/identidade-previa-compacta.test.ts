import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { templateDescriptionPtBr } from "@/modules/branding/preview";
import { TYPOGRAPHY_LABELS } from "@/modules/branding/schemas";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const page = read("src/app/(manager)/manager/identity/page.tsx");
const preview = read("src/modules/branding/components/TemplatePreview.tsx");

describe("Identidade - prévia da marca sem quebra de nome no celular", () => {
  it("nome ocupa a largura ao lado da logo, sem dividir linha com as cores", () => {
    const start = page.indexOf("data-brand-preview");
    const end = page.indexOf("searchParams.saved", start);
    const brand = page.slice(start, end);
    // Nome inteiro: largura flexível própria e proibição de quebra
    // por sílaba (nada de break-words herdado do kg-card).
    const nameAt = brand.indexOf("data-brand-preview-name");
    expect(nameAt).toBeGreaterThan(-1);
    const nameTag = brand.slice(nameAt, brand.indexOf(">", nameAt));
    expect(nameTag).toContain("min-w-0 flex-1");
    expect(nameTag).toContain("[overflow-wrap:normal]");
    expect(nameTag).toContain("[word-break:normal]");
    expect(nameTag).not.toContain("break-words");
    // A linha antiga que espremia o nome entre logo e cores sumiu.
    expect(brand).not.toContain("flex flex-wrap items-end gap-4 px-5");
    // Selo do template e cores vêm depois, em linhas próprias, inteiros.
    expect(brand.indexOf("<Badge")).toBeGreaterThan(nameAt);
    expect(brand).toContain("shrink-0 whitespace-nowrap");
    expect(brand.indexOf("<Swatch")).toBeGreaterThan(brand.indexOf("<Badge"));
    expect(brand).toContain("<Swatch color={primary} compact />");
    expect(brand).toContain("<Swatch color={secondary} compact />");
  });
});

describe("Identidade - templates compactos no celular, maiores no desktop", () => {
  it("radio, nome, selo Atual e descrição juntos antes da miniatura", () => {
    const radioAt = page.indexOf('name="template_id"');
    const atualAt = page.indexOf(">Atual</Badge>");
    const descriptionAt = page.indexOf("pl-[30px] text-sm");
    const previewAt = page.indexOf("<TemplatePreview", radioAt);
    expect(radioAt).toBeGreaterThan(-1);
    expect(atualAt).toBeGreaterThan(radioAt);
    expect(descriptionAt).toBeGreaterThan(atualAt);
    expect(previewAt).toBeGreaterThan(descriptionAt);
    // Card enxuto no celular; gate de plano e salvamento preservados.
    expect(page).toContain("rounded-2xl border p-3");
    expect(page).toContain("sm:p-4");
    expect(page).toContain("disabled={!canWrite || !allowed}");
    expect(page).toContain("Disponível nos planos Grow e Pro");
    expect(page).toContain("saveIdentityAction");
  });

  it("miniatura menor no mobile (sm restaura) e ainda diferenciada", () => {
    // Banner, foto de topo e nome encolhem no celular.
    expect(preview).toContain('className="h-8 w-full object-cover sm:h-12"');
    expect(preview).toContain('className="h-12 w-full sm:h-20"');
    expect(preview).toContain("text-base font-extrabold sm:text-xl");
    expect(preview).toContain("hidden text-xs leading-snug sm:line-clamp-1");
    // Nenhuma foto de topo em tamanho cheio sem o par sm:.
    expect(preview).not.toContain('className="h-20');
    expect(preview).not.toContain('className="h-12 w-full object-cover"');
    // Identidade de cada template continua reconhecível.
    expect(preview).toContain("bg-ink-950"); // Premium escuro
    expect(preview).toContain("font-black uppercase"); // Fast Food
    expect(preview).toContain("Leaf"); // Natural
    expect(preview).toContain(">01<"); // Minimal numerado
  });
});

describe("Identidade - acentos pt-BR na tela", () => {
  it("tipografia exibida com acento", () => {
    expect(TYPOGRAPHY_LABELS.system).toBe("Padrão do sistema");
    expect(TYPOGRAPHY_LABELS.rounded).toBe("Arredondada (amigável)");
  });

  it("descrições antigas do banco são corrigidas na exibição", () => {
    expect(
      templateDescriptionPtBr("Elegante, espacamento generoso, destaque para fotos."),
    ).toBe("Elegante, espaçamento generoso, destaque para fotos.");
    expect(
      templateDescriptionPtBr("Direto, cores fortes, pedido rapido em destaque."),
    ).toBe("Direto, cores fortes, pedido rápido em destaque.");
    expect(
      templateDescriptionPtBr("Organico, tons terrosos, foco em ingredientes."),
    ).toBe("Orgânico, tons terrosos, foco em ingredientes.");
    expect(templateDescriptionPtBr("Padrao amigavel")).toBe("Padrão amigável");
    // Texto já acentuado passa intacto.
    expect(templateDescriptionPtBr("Limpo, tipografia grande, foco no produto.")).toBe(
      "Limpo, tipografia grande, foco no produto.",
    );
    expect(page).toContain("templateDescriptionPtBr(");
  });

  it("seed e textos da tela sem as formas sem acento", () => {
    const seed = read("supabase/seed/001_plans_templates.sql");
    expect(seed).toContain("espaçamento generoso");
    expect(seed).toContain("pedido rápido");
    expect(seed).toContain("Orgânico");
    for (const src of [page, preview, seed]) {
      expect(src).not.toContain("Padrao");
      expect(src).not.toContain("rapido");
      expect(src).not.toContain("Organico");
      expect(src).not.toContain("espacamento");
    }
  });
});
