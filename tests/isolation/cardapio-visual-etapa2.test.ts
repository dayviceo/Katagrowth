import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ASSEMBLY_MAX_STEPS,
  moveAssemblyStep,
  parseAssemblySteps,
} from "@/modules/catalog/assembly";
import { optionalImageFile } from "@/lib/manager/image-file";
import { serviceAreaSchema, tableSchema } from "@/modules/qr/schemas";

/**
 * Etapa 2 - Cadastro Visual (v0.29.0): produto com foto + montagem
 * passo a passo, areas de servico e mesas com foto do local.
 * Migration 0022 fica so como arquivo local ate ele aplicar.
 */
const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("Etapa 2 - montagem passo a passo (regras puras)", () => {
  it("parseia etapas na ordem, descarta linha vazia e mantem id salvo", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const result = parseAssemblySteps(
      [id, "", ""],
      ["1º base", "2º proteína", ""],
      ["pão selado", "blend 180g no ponto", ""],
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.steps).toEqual([
        { id, title: "1º base", instruction: "pão selado" },
        { id: null, title: "2º proteína", instruction: "blend 180g no ponto" },
      ]);
    }
  });

  it("instrucao sem titulo e erro nomeado, nunca descarte silencioso", () => {
    const result = parseAssemblySteps([""], [""], ["maionese da casa"]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("falta o título");
  });

  it("limites de titulo/instrucao/quantidade sao explicados", () => {
    expect(parseAssemblySteps([""], ["x".repeat(81)], [""]).ok).toBe(false);
    expect(parseAssemblySteps([""], ["base"], ["x".repeat(301)]).ok).toBe(false);
    const many = Array.from({ length: ASSEMBLY_MAX_STEPS + 1 }, (_, i) => `etapa ${i + 1}`);
    const result = parseAssemblySteps(many.map(() => ""), many, many.map(() => ""));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(String(ASSEMBLY_MAX_STEPS));
  });

  it("id repetido vira etapa nova; id invalido nao e confiado", () => {
    const id = "22222222-2222-4222-8222-222222222222";
    const result = parseAssemblySteps([id, id, "nao-e-uuid"], ["a", "b", "c"], ["", "", ""]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.steps.map((s) => s.id)).toEqual([id, null, null]);
    }
  });

  it("subir/descer reordena sem sair da lista", () => {
    expect(moveAssemblyStep(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveAssemblyStep(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveAssemblyStep(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveAssemblyStep(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});

describe("Etapa 2 - foto opcional validada (5 MB, JPG/PNG/WebP)", () => {
  const formWith = (file: File | null) => {
    const fd = new FormData();
    if (file) fd.set("file", file);
    return fd;
  };

  it("sem arquivo = sem foto, sem erro", () => {
    expect(optionalImageFile(formWith(null))).toEqual({ ok: true, file: null });
    expect(optionalImageFile(formWith(new File([], "vazio.jpg", { type: "image/jpeg" })))).toEqual({
      ok: true,
      file: null,
    });
  });

  it("tipo errado e tamanho acima de 5 MB sao recusados com codigo", () => {
    const gif = new File(["x"], "foto.gif", { type: "image/gif" });
    expect(optionalImageFile(formWith(gif))).toEqual({ ok: false, error: "filetype" });
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "foto.jpg", {
      type: "image/jpeg",
    });
    expect(optionalImageFile(formWith(big))).toEqual({ ok: false, error: "filesize" });
    const okFile = new File(["x"], "foto.webp", { type: "image/webp" });
    const ok = optionalImageFile(formWith(okFile));
    expect(ok.ok && ok.file?.name).toBe("foto.webp");
  });
});

describe("Etapa 2 - areas e mesa com area (schemas)", () => {
  it("area valida; nome vazio/longo nao", () => {
    expect(serviceAreaSchema.safeParse({ name: "Varanda", sort_order: 1 }).success).toBe(true);
    expect(serviceAreaSchema.safeParse({ name: "  ", sort_order: 0 }).success).toBe(false);
    expect(serviceAreaSchema.safeParse({ name: "x".repeat(61) }).success).toBe(false);
  });

  it("mesa aceita area opcional; vazio vira null; lixo e recusado", () => {
    const areaId = "33333333-3333-4333-8333-333333333333";
    expect(tableSchema.safeParse({ number: 2, label: "", area_id: areaId }).data?.area_id).toBe(areaId);
    expect(tableSchema.safeParse({ number: 2, label: "", area_id: "" }).data?.area_id).toBeNull();
    expect(tableSchema.safeParse({ number: 2, label: "" }).data?.area_id).toBeNull();
    expect(tableSchema.safeParse({ number: 2, label: "", area_id: "varanda" }).success).toBe(false);
  });
});

describe("Etapa 2 - migration 0022 (arquivo local, idempotente)", () => {
  const sql = read("supabase/migrations/0022_cadastro_visual.sql");

  it("cria montagem e areas com tenant_id, RLS forcado e trigger", () => {
    for (const table of ["product_assembly_steps", "service_areas"]) {
      expect(sql).toContain(`create table if not exists public.${table}`);
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
      expect(sql).toContain(`alter table public.${table} force row level security;`);
      expect(sql).toContain(`"${table}_tenant_access"`);
    }
    expect(sql).toContain("tenant_id uuid not null references public.tenants");
    expect(sql).toContain("product_id uuid not null references public.products");
  });

  it("montagem e interna: sem grant anon; area tem anon so select restrito", () => {
    expect(sql).not.toContain("grant select on public.product_assembly_steps to anon");
    expect(sql).not.toMatch(/product_assembly_steps[^\n]*to anon/);
    expect(sql).toContain("grant select, insert, update, delete on public.product_assembly_steps to authenticated;");
    expect(sql).toContain("grant select, insert, update, delete on public.product_assembly_steps to service_role;");
    expect(sql).toContain("grant select on public.service_areas to anon;");
    expect(sql).toContain('"service_areas_menu_anon_read"');
    expect(sql).toContain("t.status = 'active'");
  });

  it("mesa ganha area opcional e foto sem apagar nada existente", () => {
    expect(sql).toContain("add column if not exists area_id uuid");
    expect(sql).toContain("references public.service_areas (id) on delete set null");
    expect(sql).toContain("add column if not exists photo_path text");
    expect(sql).not.toMatch(/drop table|delete from|truncate/i);
  });

  it("visao publica de mesas expoe so area/foto, security_invoker", () => {
    expect(sql).toContain("create or replace view public.public_menu_tables");
    expect(sql).toContain("security_invoker = true");
    expect(sql).toContain("a.name as area_name");
    expect(sql).toContain("a.photo_path as area_photo_path");
    expect(sql).toContain("grant select on public.public_menu_tables to anon, authenticated;");
  });

  it("documenta a ordem aplicar 0022 antes do deploy", () => {
    expect(sql).toContain("ANTES do deploy");
  });
});

describe("Etapa 2 - telas ligadas (produto, mesas/areas, cliente)", () => {
  it("editor de montagem na criacao e na edicao do produto", () => {
    const catalog = read("src/app/(manager)/manager/catalog/page.tsx");
    const detail = read("src/app/(manager)/manager/catalog/products/[id]/page.tsx");
    expect(catalog).toContain("<AssemblyStepsEditor initialSteps={[]} />");
    expect(catalog).toContain('ariaLabel="Escolher foto do novo produto"');
    expect(detail).toContain("<AssemblyStepsEditor");
    expect(detail).toContain("Montagem do prato");
    expect(detail).toContain("não aparece para o cliente");
  });

  it("foto do dono entra no cardapio e e editavel (mostrar/ocultar)", () => {
    const service = read("src/modules/catalog/service.ts");
    expect(service).toContain("approved: input.approved ?? true");
    expect(service).toContain("setProductImageApproved");
    const detail = read("src/app/(manager)/manager/catalog/products/[id]/page.tsx");
    expect(detail).toContain("Mostrar no cardápio");
    expect(detail).toContain("Ocultar");
    expect(detail).not.toContain("Aguardando aprovação");
  });

  it("miniatura real na lista do catalogo e selo de etapas", () => {
    const catalog = read("src/app/(manager)/manager/catalog/page.tsx");
    expect(catalog).toContain("listTenantProductImages");
    expect(catalog).toContain("Montagem: {stepCount}");
    expect(catalog).toContain('className="h-28 w-full object-cover"');
  });

  it("areas e mesas com foto/miniatura em /manager/qr, tudo editavel", () => {
    const page = read("src/app/(manager)/manager/qr/page.tsx");
    for (const text of [
      "Áreas de serviço ({areas.length})",
      "Mesas do salão ({tables.length})",
      "createAreaAction",
      "updateAreaAction",
      "deleteAreaAction",
      "uploadAreaPhotoAction",
      "removeAreaPhotoAction",
      "uploadTablePhotoAction",
      "removeTablePhotoAction",
      "Sem área",
      "mesas ficam sem área",
    ]) {
      expect(page).toContain(text);
    }
    // QR geral continua no fim (Etapa 1 nao regrediu).
    expect(page.indexOf("Mesas do salão ({tables.length})")).toBeLessThan(
      page.indexOf("QR geral do cardápio</h2>"),
    );
    const actions = read("src/app/(manager)/manager/qr/actions.ts");
    expect(actions).toContain("requireCatalogWriter");
    expect(actions).not.toContain("createServiceRoleClient");
  });

  it("excluir area solta as mesas, nunca apaga mesa", () => {
    const service = read("src/modules/qr/service.ts");
    const start = service.indexOf("export async function deleteServiceArea");
    const body = service.slice(start, service.indexOf("export async function", start + 10));
    expect(body).toContain('.update({ area_id: null })');
    expect(body).not.toContain('.from("tables")\n    .update({ deleted_at');
  });

  it("faixa de mesa do cliente mostra miniatura/area so se cadastrado", () => {
    const browser = read("src/modules/menu/components/MenuBrowser.tsx");
    expect(browser).toContain("identifiedTable?.image_url");
    expect(browser).toContain("identifiedTable?.area_name");
    expect(browser).toContain("Mesa {tableNumber} — pedido para esta mesa");
    const menuService = read("src/modules/menu/service.ts");
    expect(menuService).toContain("area_name, photo_path, area_photo_path");
    // Fallback pre-0022: colunas antigas.
    expect(menuService).toContain('.select("id, tenant_id, number, label")');
    const cart = read("src/modules/orders/components/OrderCart.tsx");
    expect(cart).toContain("table.area_name");
  });

  it("upload reusa bucket product-images em pasta venue, sem servico pago", () => {
    const storage = read("src/lib/manager/storage.ts");
    expect(storage).toContain("uploadVenueImageFile");
    expect(storage).toContain("/venue/${kind}/");
    expect(storage).toContain("PRODUCT_IMAGES_BUCKET");
  });

  it("falha de leitura nunca apaga montagem nem desvincula area", () => {
    const editor = read("src/modules/catalog/components/AssemblyStepsEditor.tsx");
    expect(editor).toContain('name="assembly_present"');
    const actions = read("src/app/(manager)/manager/catalog/actions.ts");
    expect(actions).toContain('formData.get("assembly_present") === "1"');
    expect(actions).toContain("if (assemblyPresent)");
    const detail = read("src/app/(manager)/manager/catalog/products/[id]/page.tsx");
    expect(detail).toContain('settled[4].status === "fulfilled"');
    const qrPage = read("src/app/(manager)/manager/qr/page.tsx");
    expect(qrPage).toContain("areasResult.failed ? (");
    expect(qrPage).toContain('<input type="hidden" name="area_id" value={table.area_id ?? ""} />');
  });

  it("versao 0.31.0", () => {
    const pkg = JSON.parse(read("package.json")) as { version: string };
    expect(pkg.version).toBe("0.35.0");
  });
});
