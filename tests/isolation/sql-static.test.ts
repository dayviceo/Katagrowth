import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const migrations = readdirSync(path.join(root, "supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .map((f) => readFileSync(path.join(root, "supabase/migrations", f), "utf-8"));
const allSql = migrations.join("\n");
const seed = readFileSync(path.join(root, "supabase/seed/001_plans_templates.sql"), "utf-8");
const envExample = readFileSync(path.join(root, ".env.example"), "utf-8");
const browserClient = readFileSync(path.join(root, "src/lib/supabase/client.ts"), "utf-8");

// tenants NAO entra aqui: e a entidade-raiz, nao tem tenant_id (ele E o tenant).
const PRIVATE_TABLES = [
  "tenant_domains","tenant_members","subscriptions","billing_events",
  "leads","support_tickets","audit_logs","domain_events","tenant_branding",
  "tenant_settings","categories","products","product_images","addon_groups",
  "addon_options","product_addon_groups","tables","qr_codes","orders",
  "order_items","order_item_addons","order_status_history","studio_assets",
];

describe("SQL estatico (sem banco ao vivo)", () => {
  it("toda tabela privada tem tenant_id NOT NULL", () => {
    for (const t of PRIVATE_TABLES) {
      const tableName = t === "tables" ? '"tables"' : t;
      // Sem \\b apos aspas: " e espaco sao ambos nao-palavra, nao ha fronteira.
      const pattern = new RegExp(`create table public\\.${tableName}(\\b)?[\\s\\S]*?tenant_id uuid not null`, "i");
      expect(allSql, `tabela ${t} sem tenant_id`).toMatch(pattern);
    }
  });
  it("RLS + FORCE em todas as tabelas privadas", () => {
    for (const t of PRIVATE_TABLES) {
      const name = t === "tables" ? '"tables"' : t;
      expect(allSql).toContain(`alter table public.${name} enable row level security;`);
      expect(allSql).toContain(`alter table public.${name} force row level security;`);
    }
  });
  it("preco congelado nos itens do pedido", () => {
    expect(allSql).toContain("unit_price_cents integer not null");
    expect(allSql).toContain("price_cents integer not null");
  });
  it("visoes publicas nao expoem campos internos", () => {
    expect(allSql).not.toMatch(/public_menu_products[\s\S]{0,600}cost_price/i);
    expect(allSql).toContain("public_menu_products");
    expect(allSql).toContain("security_invoker = true");
  });
  it("seed honesto: so planos e templates", () => {
    expect(seed).toContain("insert into public.plans");
    expect(seed).toContain("insert into public.templates");
    expect(seed).not.toMatch(/insert into public\.(tenants|products|orders)/i);
    expect(seed).toContain("4900"); // Start R$49
    expect(seed).toContain("9900"); // Grow R$99
    expect(seed).toContain("19900"); // Pro R$199
  });
  it(".env.example so tem nomes, nenhum valor ou segredo", () => {
    expect(envExample).not.toMatch(/sk-|eyJ|-----BEGIN/);
    for (const line of envExample.split("\n")) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith("#") && trimmed.includes("=")) {
        expect(trimmed.split("=")[1].trim()).toBe("");
      }
    }
  });
  it("cliente de navegador nao usa service_role", () => {
    expect(browserClient).not.toContain("SERVICE_ROLE");
    expect(browserClient).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  });
});
