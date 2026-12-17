/**
 * Sprint cliente + ortografia (2026-12-16) — feedback real da Fábia
 * Vitória: (1) cliente não achava onde acompanhar o pedido;
 * (2) faltava relatar "meu pedido veio faltando algo";
 * (3) ortografia de tudo, até os e-mails (convite sem acentos).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  activeOrderStorageKey,
  canReportOrderIssue,
  isActiveOrderStatus,
  MAX_ORDER_ISSUE_REPORTS,
  ORDER_HISTORY_MAX,
  ORDER_ISSUE_LABELS,
  parseOrderHistory,
  parseSavedOrder,
  trackingStepLabels,
  upsertOrderHistory,
  validateOrderIssue,
  type SavedOrder,
} from "@/modules/orders/customer";
import { buildInviteAcceptedEmail, buildInviteEmail } from "@/modules/email/brevo";
import { inviteWhatsAppUrl } from "@/modules/team/invite";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const TOKEN = "a".repeat(32);
const saved = (over: Partial<SavedOrder> = {}): SavedOrder => ({
  token: TOKEN,
  tenantSlug: "cantina-teste",
  shortCode: "KG-TEST",
  placedAt: "2026-12-16T21:00:00.000Z",
  ...over,
});

describe("acompanhamento visível — pedido salvo no aparelho", () => {
  it("parse defensivo: token/slug inválidos não viram faixa fantasma", () => {
    expect(parseSavedOrder(JSON.stringify(saved()))).toEqual(saved());
    expect(parseSavedOrder(JSON.stringify(saved({ token: "curto" })))).toBeNull();
    expect(parseSavedOrder(JSON.stringify(saved({ tenantSlug: "https://x" })))).toBeNull();
    expect(parseSavedOrder("lixo")).toBeNull();
    expect(parseSavedOrder(null)).toBeNull();
    expect(activeOrderStorageKey("cantina-teste")).toBe("katagrowth-active-order-cantina-teste");
  });

  it("histórico: novo no topo, sem duplicar token, teto de 10", () => {
    const other = saved({ token: "b".repeat(32), shortCode: "KG-OUTR" });
    expect(upsertOrderHistory([other], saved())[0].token).toBe(TOKEN);
    expect(upsertOrderHistory([saved()], saved())).toHaveLength(1);
    const many = Array.from({ length: 15 }, (_, i) =>
      saved({ token: String(i).padStart(32, "0") }),
    );
    expect(parseOrderHistory(JSON.stringify(many))).toHaveLength(ORDER_HISTORY_MAX);
    expect(parseOrderHistory("não é json")).toEqual([]);
  });

  it("ativo = ainda em andamento; etapas em linguagem simples por modo", () => {
    expect(isActiveOrderStatus("received")).toBe(true);
    expect(isActiveOrderStatus("ready")).toBe(true);
    expect(isActiveOrderStatus("completed")).toBe(false);
    expect(isActiveOrderStatus("cancelled")).toBe(false);
    expect(trackingStepLabels("delivery")).toEqual([
      "Recebido",
      "Aceito",
      "Preparando",
      "Saiu para entrega",
      "Entregue",
    ]);
    expect(trackingStepLabels("pickup")[3]).toBe("Pronto para retirar");
    expect(trackingStepLabels("table")[3]).toBe("A caminho da mesa");
  });

  it("fiação: faixa no cardápio, salvamento ao pedir e Meus pedidos", () => {
    const browser = read("src/modules/menu/components/MenuBrowser.tsx");
    expect(browser).toContain("<ActiveOrderBar");
    expect(browser).toContain("activeOrderStorageKey(data.tenant.slug)");
    expect(browser).toContain("upsertOrderHistory");
    const bar = read("src/modules/menu/components/ActiveOrderBar.tsx");
    expect(bar).toContain("Acompanhar pedido");
    expect(bar).toContain("Ver andamento");
    expect(bar).toContain("sticky top-0");
    const account = read("src/modules/menu/components/CustomerAccountBar.tsx");
    expect(account).toContain("Meus pedidos");
    expect(account).toContain("parseOrderHistory");
    const tracking = read("src/modules/orders/components/OrderTracking.tsx");
    expect(tracking).toContain("trackingStepLabels(order.fulfillment)");
    expect(tracking).toContain("serializeSavedOrder(saved)");
  });
});

describe("relato de problema do pedido", () => {
  it("categorias rápidas + texto; outro exige contar o que houve", () => {
    expect(ORDER_ISSUE_LABELS.missing_item).toBe("Faltou um item");
    expect(validateOrderIssue("missing_item", null)).toBeNull();
    expect(validateOrderIssue("cold", "veio morno")).toBeNull();
    expect(validateOrderIssue("other", "")).toMatch(/Conte rapidinho/);
    expect(validateOrderIssue("other", "veio faltando guardanapo")).toBeNull();
    expect(validateOrderIssue("inventado", null)).toMatch(/Escolha o que aconteceu/);
    expect(validateOrderIssue("wrong_item", "x".repeat(501))).toMatch(/500 caracteres/);
  });

  it("durante e depois da entrega; cancelado não; teto anti-spam", () => {
    expect(canReportOrderIssue("received")).toBe(true);
    expect(canReportOrderIssue("preparing")).toBe(true);
    expect(canReportOrderIssue("completed")).toBe(true);
    expect(canReportOrderIssue("cancelled")).toBe(false);
    expect(MAX_ORDER_ISSUE_REPORTS).toBe(5);
  });

  it("fiação: rota, auditoria, aviso ao restaurante e destaque no painel", () => {
    const route = read("src/app/api/orders/[token]/issue/route.ts");
    expect(route).toContain("reportOrderIssueByCustomer");
    const service = read("src/modules/orders/service.ts");
    expect(service).toContain('ORDER_ISSUE_AUDIT_ACTION = "order.issue_reported"');
    expect(service).toContain('notifyRoles(service, order.tenant_id, ["owner", "manager", "staff"]');
    expect(service).toContain("MAX_ORDER_ISSUE_REPORTS");
    expect(service).toContain("listLatestOrderIssues");
    const tracking = read("src/modules/orders/components/OrderTracking.tsx");
    expect(tracking).toContain("Faltou algo ou houve um problema?");
    expect(tracking).toContain("Relato enviado ao restaurante");
    expect(tracking).toContain("Corrigir relato");
    const ordersPage = read("src/app/(manager)/manager/orders/page.tsx");
    expect(ordersPage).toContain("Problema relatado pelo cliente");
    expect(ordersPage).toContain("listLatestOrderIssues");
    const notifications = read("src/app/(manager)/manager/notifications/page.tsx");
    expect(notifications).toContain('order_issue: "Problema relatado pelo cliente"');
  });
});

describe("ortografia — e-mails e mensagens geradas", () => {
  it("e-mail de convite acentuado, com botão e link de reserva", () => {
    const email = buildInviteEmail({
      employeeName: "Fábia Vitória",
      restaurantName: "Cantina Teste",
      roleLabel: "Garçom",
      url: "https://katagrowth.pages.dev/convite/abc123",
      expiresAt: "2026-12-23T12:00:00.000Z",
    });
    expect(email.textContent).toContain("Olá, Fábia Vitória!");
    expect(email.textContent).toContain("Você foi cadastrado(a) como Garçom");
    expect(email.textContent).toContain("O link vale até 23/12/2026. Se expirar, peça um novo");
    expect(email.textContent).toContain("Se você não esperava este convite, ignore este e-mail.");
    expect(email.htmlContent).toContain("Aceitar convite e criar senha");
    expect(email.htmlContent).toContain("Se o botão não funcionar");
  });

  it("convite aceito e WhatsApp do convite acentuados", () => {
    const accepted = buildInviteAcceptedEmail({
      employeeName: "Fábia Vitória",
      restaurantName: "Cantina Teste",
      roleLabel: "Garçom",
    });
    expect(accepted.textContent).toContain("ativou o acesso como Garçom");
    const url = inviteWhatsAppUrl({
      phone: "47999991234",
      employeeName: "Fábia Vitória",
      restaurantName: "Cantina Teste",
      roleLabel: "Garçom",
      url: "https://katagrowth.pages.dev/convite/abc123",
    });
    const text = decodeURIComponent(url ?? "");
    expect(text).toContain("Olá, Fábia Vitória! Você foi cadastrado(a) como Garçom");
  });

  it("nenhuma string visível com erro conhecido (varredura do src)", () => {
    const forbidden =
      /\b(Ola|Voce|voce|nao|Nao|ate|peca|Peca|configuracao|estao|tambem|apos|entao|funcao|atencao|Atencao|informacao|avaliacao|observacao|endereco|invalido|invalida|possivel|responsavel|disponivel|indisponivel|cardapio|Cardapio|sera|comeca|historico|numero|codigo|usuario|obrigatorio|necessario|ultimo|proximo|pagina|servico|preco|Preco|promocao|rapido|organico|espacamento|padrao|conexao|atualizacao|notificacao|lancamento|horario|inicio|gratis|atribuicao|funcionario|Funcionario|garcom|Garcom|balcao|automatico|opcao|minimo|maximo|unica|eletronico|digitacao|confirmacao|dominio|proprio|confiavel|criacao|automacoes|botao|descricao|operacao|publico|catalogo|comecar)\b/;
    // Exceções internas documentadas: padrões que corrigem avisos
    // antigos na exibição e chaves de navegação/token salvo.
    const skipFiles = new Set([
      "src/modules/notifications/service.ts",
      "src/lib/manager/nav-groups.ts",
    ]);
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry)) {
          const rel = full.slice(root.length + 1);
          if (skipFiles.has(rel)) continue;
          const text = readFileSync(full, "utf8");
          for (const match of text.matchAll(/"([^"\\]*(?:\\.[^"\\]*)*)"|`([^`\\]*(?:\\.[^`\\]*)*)`/g)) {
            const value = match[1] ?? match[2] ?? "";
            if (value === "lancamento") continue; // token interno do salvo
            if (forbidden.test(value)) offenders.push(`${rel}: ${value.slice(0, 80)}`);
          }
        }
      }
    };
    walk(join(root, "src"));
    expect(offenders).toEqual([]);
  });
});
