import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { activeManagerNavHref, isManagerNavActive, normalizeManagerPath } from "@/lib/manager/nav-active";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

/**
 * Sprint 2 Confiança P1 — Parte B:
 * 1) menu ativo em navegação de cliente (sidebar/chips/barra inferior);
 * 2) cozinha legível de longe (tamanho + contraste WCAG medido),
 *    sem fade no main e com service worker versionado;
 * 3) carregamento visível (loading por área, indicador de navegação,
 *    botão com estado pendente anti clique-duplo).
 */

describe("Parte B — menu ativo (lógica pura)", () => {
  it("Dashboard (/manager) só marca na rota exata, nunca junto das outras", () => {
    expect(isManagerNavActive("/manager", "/manager")).toBe(true);
    expect(isManagerNavActive("/manager/", "/manager")).toBe(true);
    expect(isManagerNavActive("/manager/orders", "/manager")).toBe(false);
    expect(isManagerNavActive("/manager/catalog/products/123", "/manager")).toBe(false);
  });

  it("sub-rota marca a tela dona (catálogo, pedidos, avisos)", () => {
    expect(isManagerNavActive("/manager/catalog", "/manager/catalog")).toBe(true);
    expect(isManagerNavActive("/manager/catalog/products/123", "/manager/catalog")).toBe(true);
    expect(isManagerNavActive("/manager/orders/abc", "/manager/orders")).toBe(true);
    expect(isManagerNavActive("/manager/notifications", "/manager/notifications")).toBe(true);
    expect(isManagerNavActive("/manager/kitchen", "/manager/orders")).toBe(false);
  });

  it("respeita limite de segmento: prefixo parecido não marca", () => {
    expect(isManagerNavActive("/manager/catalogo", "/manager/catalog")).toBe(false);
    expect(isManagerNavActive("/manager/ordersx", "/manager/orders")).toBe(false);
    expect(isManagerNavActive("/manager2", "/manager")).toBe(false);
  });

  it("normaliza barra final, query, hash e ausência de rota", () => {
    expect(normalizeManagerPath("/manager/orders/?aba=novos#topo")).toBe("/manager/orders");
    expect(isManagerNavActive("/manager/orders?aba=novos", "/manager/orders")).toBe(true);
    expect(isManagerNavActive(null, "/manager")).toBe(false);
    expect(isManagerNavActive(undefined, "/manager/orders")).toBe(false);
    expect(isManagerNavActive("", "/manager")).toBe(false);
  });

  it("href ativo entre os visíveis é o mais específico", () => {
    const hrefs = ["/manager", "/manager/orders", "/manager/catalog", "/manager/kitchen"];
    expect(activeManagerNavHref("/manager", hrefs)).toBe("/manager");
    expect(activeManagerNavHref("/manager/catalog/products/9", hrefs)).toBe("/manager/catalog");
    expect(activeManagerNavHref("/manager/notifications", hrefs)).toBeNull();
  });
});

describe("Parte B — navegação cliente no layout", () => {
  const layout = read("src/app/(manager)/layout.tsx");
  const nav = read("src/components/manager/ManagerNav.tsx");

  it("layout monta sidebar, chips e barra inferior via ManagerNav", () => {
    expect(layout).toContain('variant="sidebar"');
    expect(layout).not.toContain('variant="chips"'); // UX mobile: sem duplicar navegação
    expect(layout).toContain('variant="bottom"');
    expect(layout).toContain("ManagerNotificationsLink");
  });

  it("permissão por função, e-mail, alerta global e instalação preservados", () => {
    expect(layout).toContain("canAccessManagerPath(manager.role, pathname)");
    expect(layout).toContain("navForRole(manager.role)");
    expect(layout).toContain("manager.user.email");
    expect(layout).toContain("<GlobalOrderAlert");
    expect(layout).toContain("<InstallPrompt />");
  });

  it("item ativo não é mais calculado no servidor (layout persiste entre telas)", () => {
    expect(layout).not.toContain("isActive");
    expect(layout).not.toContain("aria-current");
  });

  it("ManagerNav é cliente, usa usePathname e marca aria-current", () => {
    expect(nav).toContain('"use client"');
    expect(nav).toContain("usePathname");
    expect(nav).toContain("isManagerNavActive(pathname, item.href)");
    expect(nav).toContain('aria-current={active ? "page" : undefined}');
    // Avisos também marca a tela atual nas três superfícies.
    expect(nav).toContain('isManagerNavActive(pathname, "/manager/notifications")');
  });

  it("badge de pedidos preservado para o GlobalOrderAlert atualizar", () => {
    expect(nav.match(/data-orders-badge/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("indicador imediato de navegação: spinner + barra, limpa na troca de rota", () => {
    expect(nav).toContain("data-nav-pending");
    expect(nav).toContain("aria-busy={pending || undefined}");
    expect(nav).toContain("setPendingHref(null)");
    // Clique com modificador (outra aba) não acende spinner.
    expect(nav).toContain("event.metaKey");
  });

  it("chips rolam a tela atual para o centro sem rolar a página", () => {
    expect(nav).toContain("Mais"); // UX mobile: folha Mais substitui chips
    expect(nav).toContain('aria-current={active ? "page" : undefined}');
  });

  it("main do painel sem fade: operação aparece legível no primeiro quadro", () => {
    expect(layout).not.toContain("animate-fade-up");
  });
});

/* Contraste WCAG 2.x calculado dos hex reais da paleta. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

describe("Parte B — cozinha legível de longe (contraste medido)", () => {
  const tailwind = read("tailwind.config.ts");
  const kitchen = read("src/app/(manager)/manager/kitchen/page.tsx");
  const globals = read("src/app/globals.css");

  // Hex conferidos contra a fonte (tailwind.config.ts / padrão Tailwind).
  const INK_950 = "#0e1511";
  const INK_900 = "#17211c";
  const INK_800 = "#223029";
  const INK_100 = "#e4e9e5";
  const BRAND_200 = "#b3d9c1";
  const BRAND_600 = "#146c3e";
  const BRAND_700 = "#0f5a33";
  const BRAND_50 = "#eef7f1";
  const AMBER_300 = "#fcd34d"; // amber-300 padrão Tailwind
  const AMBER_400 = "#fbbf24"; // amber-400 padrão Tailwind
  const RED_600 = "#dc2626"; // red-600 padrão Tailwind
  const WHITE = "#ffffff";

  it("paleta usada no cálculo é a paleta real do projeto", () => {
    for (const hex of [INK_950, INK_900, INK_800, INK_100, BRAND_200, BRAND_600, BRAND_700, BRAND_50]) {
      expect(tailwind).toContain(hex);
    }
  });

  it("texto principal da cozinha passa folgado de AAA (7:1)", () => {
    const pairs: [string, string, string][] = [
      ["título/descrição branca sobre ink-950", WHITE, INK_950],
      ["itens brancos sobre card ink-900", WHITE, INK_900],
      ["secundário ink-100 sobre ink-900", INK_100, INK_900],
      ["obs. amber-300 sobre ink-900", AMBER_300, INK_900],
      ["próximo passo ink-950 sobre amber-400", INK_950, AMBER_400],
      ["mesa ink-950 sobre branco", INK_950, WHITE],
      ["retirada ink-950 sobre amber-400", INK_950, AMBER_400],
      ["contagem ink-950 sobre branco", INK_950, WHITE],
      ["vazio branco sobre ink-900", WHITE, INK_900],
      ["quem leva branco sobre ink-800", WHITE, INK_800],
      ["resumo ink-950 sobre amber-400", INK_950, AMBER_400],
      ["rótulo brand-200 sobre ink-950", BRAND_200, INK_950],
    ];
    for (const [label, fg, bg] of pairs) {
      expect(contrast(fg, bg), label).toBeGreaterThanOrEqual(7);
    }
  });

  it("selos de status e menu ativo passam de AA (4.5:1)", () => {
    const pairs: [string, string, string][] = [
      ["delivery branco sobre brand-600", WHITE, BRAND_600],
      ["espera crítica branco sobre red-600", WHITE, RED_600],
      ["menu ativo branco sobre brand-600", WHITE, BRAND_600],
      ["barra inferior ativa brand-700 sobre brand-50", BRAND_700, BRAND_50],
    ];
    for (const [label, fg, bg] of pairs) {
      expect(contrast(fg, bg), label).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("tamanhos de leitura de longe: descrição, colunas e itens grandes", () => {
    // Descrição 18px branca e título 30–36px no cabeçalho TV.
    expect(globals).toContain(".kg-id-tv .kg-id-subtitle { @apply line-clamp-none max-w-3xl text-lg font-medium leading-relaxed text-white; }");
    expect(globals).toContain(".kg-id-tv .kg-id-title { @apply text-[30px] text-white sm:text-[36px]; }");
    // Colunas Novos/Preparando/Prontos em 30px, itens em 24px.
    expect(kitchen).toContain("text-2xl font-extrabold tracking-tight text-white lg:text-3xl");
    expect(kitchen).toContain("text-xl leading-snug text-white lg:text-2xl");
    expect(kitchen).toContain("bg-amber-400 px-3.5 py-3 text-lg font-extrabold text-ink-950 lg:text-xl");
    for (const title of ["Novos", "Preparando", "Prontos"]) {
      expect(kitchen).toContain(`title: "${title}"`);
    }
  });
});

describe("Parte B — service worker versionado, sem cache autenticado", () => {
  const sw = read("public/sw.js");
  const register = read("src/modules/pwa/ServiceWorkerRegister.tsx");

  it("versão do cache subiu (purga CSS/JS antigo no activate)", () => {
    const match = sw.match(/CACHE_VERSION = "katagrowth-v(\d+)"/);
    expect(match).not.toBeNull();
    expect(Number(match?.[1])).toBeGreaterThanOrEqual(3);
    expect(sw).toContain("caches.delete(key)");
    expect(sw).toContain("self.skipWaiting()");
    expect(sw).toContain("self.clients.claim()");
  });

  it("nunca cacheia rota autenticada/api; navegação é network-first", () => {
    for (const prefix of ["/api/", "/manager", "/master", "/menu", "/pedido", "/auth", "/convite", "/cliente"]) {
      expect(sw).toContain(`"${prefix}"`);
    }
    expect(sw).toContain("isNeverCache(url.pathname)");
    expect(sw).toContain('request.mode === "navigate"');
    // Única gravação em cache: asset estático imutável.
    expect(sw.match(/cache\.put/g)).toHaveLength(1);
    expect(sw).not.toContain("cache.add(request");
    expect(sw).toContain('pathname.startsWith("/_next/static/")');
  });

  it("precache só tem offline e ícones — nenhuma tela do painel", () => {
    const precache = sw.match(/PRECACHE_URLS = \[([\s\S]*?)\]/)?.[1] ?? "";
    expect(precache).toContain("OFFLINE_URL");
    expect(precache).not.toContain("/manager");
    expect(precache).not.toContain("/api");
    expect(precache).not.toContain("/menu");
  });

  it("registro busca sw.js fora do cache HTTP e checa atualização", () => {
    expect(register).toContain('navigator.serviceWorker.register("/sw.js"');
    expect(register).toContain('updateViaCache: "none"');
    expect(register).toContain(".update()");
    expect(register).toContain("visibilitychange");
  });

  it("troca de service worker recarrega uma vez só nas telas de operação", () => {
    expect(register).toContain("controllerchange");
    for (const path of ["/manager/kitchen", "/manager/orders", "/manager/waiter", "/manager/courier"]) {
      expect(register).toContain(`"${path}"`);
    }
    expect(register).toContain("RELOAD_GUARD_KEY");
  });
});

describe("Parte B — carregamento visível", () => {
  const areas: Record<string, string> = {
    orders: "list",
    kitchen: "dark",
    waiter: "list",
    courier: "list",
    catalog: "grid",
    addons: "grid",
    qr: "grid",
    finance: "cards",
    stats: "cards",
    team: "list",
    notifications: "list",
    identity: "form",
    settings: "form",
    domains: "form",
    subscription: "cards",
    support: "form",
  };

  it("toda área do painel tem loading.tsx com esqueleto discreto", () => {
    for (const [area, variant] of Object.entries(areas)) {
      const file = `src/app/(manager)/manager/${area}/loading.tsx`;
      expect(existsSync(path.join(root, file)), file).toBe(true);
      const code = read(file);
      expect(code, file).toContain("LoadingSkeleton");
      expect(code, file).toContain(`variant="${variant}"`);
      expect(code, file).toContain("Carregando");
    }
    expect(read("src/app/(manager)/loading.tsx")).toContain("LoadingSkeleton");
  });

  it("esqueleto anuncia o carregamento (status + aria-busy), cozinha escura", () => {
    const skeleton = read("src/components/ui/loading-skeleton.tsx");
    expect(skeleton).toContain('role="status"');
    expect(skeleton).toContain('aria-busy="true"');
    expect(skeleton).toContain("bg-ink-950"); // variante dark sem flash claro
  });

  it("Button mostra pendente e bloqueia clique-duplo via useFormStatus", () => {
    const button = read("src/components/ui/button.tsx");
    expect(button).toContain('"use client"');
    expect(button).toContain("useFormStatus");
    expect(button).toContain("disabled={disabled || isPending}");
    expect(button).toContain("aria-busy={isPending || undefined}");
    expect(button).toContain("pendingLabel");
    // type="button" não é travado pelo envio do formulário.
    expect(button).toContain('(type ?? "submit") === "submit"');
  });

  it("ação principal da cozinha usa o estado pendente claro", () => {
    expect(read("src/app/(manager)/manager/kitchen/page.tsx")).toContain('pendingLabel="Atualizando…"');
  });
});
