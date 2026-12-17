import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildMenuManifest } from "@/modules/pwa/menu-manifest";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

/**
 * Ícones PNG são gerados em runtime (next/og) pelas rotas
 * src/app/icons/*.png/route.tsx — o push snapshot UTF-8 rejeita
 * binários, então nenhum PNG pode existir no repositório.
 */
const ICON_ROUTES: Record<string, { route: string; size: number; maskable?: boolean }> = {
  "/icons/icon-192.png": { route: "src/app/icons/icon-192.png/route.tsx", size: 192 },
  "/icons/icon-512.png": { route: "src/app/icons/icon-512.png/route.tsx", size: 512 },
  "/icons/icon-maskable-512.png": {
    route: "src/app/icons/icon-maskable-512.png/route.tsx",
    size: 512,
    maskable: true,
  },
  "/icons/apple-touch-icon.png": { route: "src/app/icons/apple-touch-icon.png/route.tsx", size: 180 },
};

describe("PWA — manifest do painel", () => {
  const manifest = JSON.parse(read("public/manifest.webmanifest"));

  it("campos essenciais instaláveis, em pt-BR acentuado", () => {
    expect(manifest.name).toBe("KataGrowth");
    expect(manifest.short_name).toBe("KataGrowth");
    expect(manifest.description).toContain("cardápio");
    expect(manifest.lang).toBe("pt-BR");
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/manager");
    expect(manifest.scope).toBe("/");
    expect(manifest.theme_color).toBe("#17211c"); // --kg-active-bg (etapa 3)
    expect(manifest.background_color).toBe("#f5f4ef"); // --kg-bg claro
  });

  it("ícones 192/512/maskable + svg; PNGs vêm de rotas runtime, sem binário no repo", () => {
    const bySrc = new Map(manifest.icons.map((i: { src: string }) => [i.src, i]));
    expect(bySrc.get("/icons/icon-192.png")).toMatchObject({ sizes: "192x192", purpose: "any" });
    expect(bySrc.get("/icons/icon-512.png")).toMatchObject({ sizes: "512x512", purpose: "any" });
    expect(bySrc.get("/icons/icon-maskable-512.png")).toMatchObject({ sizes: "512x512", purpose: "maskable" });
    expect(bySrc.has("/icon.svg")).toBe(true);
    expect(existsSync(path.join(root, "public/icon.svg"))).toBe(true);
    // Nenhum PNG binário em public/ (snapshot UTF-8 rejeita binários).
    expect(existsSync(path.join(root, "public/icons"))).toBe(false);
    for (const [src, { route, size, maskable }] of Object.entries(ICON_ROUTES)) {
      const code = read(route);
      expect(code, src).toContain('export const runtime = "edge"');
      expect(code, src).toContain(
        maskable ? `renderKataGrowthIcon(${size}, true)` : `renderKataGrowthIcon(${size})`,
      );
    }
    const generator = read("src/modules/pwa/icon-image.tsx");
    expect(generator).toContain('from "next/og"');
    expect(generator).toContain("ImageResponse");
    expect(generator).toContain("width: size");
    expect(generator).toContain("height: size");
  });
});

describe("PWA — service worker seguro", () => {
  const sw = read("public/sw.js");

  it("nunca cacheia rotas dinâmicas/autenticadas", () => {
    for (const prefix of ["/api/", "/manager", "/master", "/menu", "/pedido", "/auth", "/convite"]) {
      expect(sw).toContain(`"${prefix}"`);
    }
    expect(sw).toContain("NEVER_CACHE_PREFIXES");
    expect(sw).toContain("isNeverCache(url.pathname)");
  });

  it("cache só de estático imutável, cache-first; navegação network-first com offline", () => {
    expect(sw).toContain('pathname.startsWith("/_next/static/")');
    expect(sw).toContain('pathname.startsWith("/icons/")');
    expect(sw).toContain('request.mode === "navigate"');
    expect(sw).toContain('const OFFLINE_URL = "/offline.html"');
    // A única gravação em cache é a do asset estático (cache.put uma vez).
    expect(sw.match(/cache\.put/g)).toHaveLength(1);
    expect(sw).not.toContain("cache.add(request");
  });

  it("cache versionado, limpeza no activate e push preservado com ícone PNG", () => {
    expect(sw).toContain("CACHE_VERSION");
    expect(sw).toContain("caches.delete(key)");
    expect(sw).toContain("self.clients.claim()");
    expect(sw).toContain('addEventListener("push"');
    expect(sw).toContain('addEventListener("notificationclick"');
    expect(sw).toContain('icon: "/icons/icon-192.png"');
  });

  it("página offline existe, minimalista e honesta em pt-BR", () => {
    const offline = read("public/offline.html");
    expect(offline).toContain('lang="pt-BR"');
    expect(offline).toContain("Você está sem conexão");
    expect(offline).toContain("precisa de internet");
  });
});

describe("PWA — registro e prompt de instalação", () => {
  it("registro global no layout raiz, só produção, sem quebrar SSR", () => {
    const register = read("src/modules/pwa/ServiceWorkerRegister.tsx");
    expect(register).toContain('"use client"');
    expect(register).toContain('navigator.serviceWorker.register("/sw.js"');
    expect(register).toContain('process.env.NODE_ENV !== "production"');
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain("<ServiceWorkerRegister />");
    expect(layout).toContain('manifest: "/manifest.webmanifest"');
    expect(layout).toContain("apple-touch-icon.png");
  });

  it("prompt captura beforeinstallprompt, dispensa ~30 dias, some instalado, ajuda iOS", () => {
    const prompt = read("src/modules/pwa/InstallPrompt.tsx");
    expect(prompt).toContain("beforeinstallprompt");
    expect(prompt).toContain("Instalar aplicativo");
    expect(prompt).toContain("INSTALL_DISMISS_DAYS = 30");
    expect(prompt).toContain("localStorage");
    expect(prompt).toContain("(display-mode: standalone)");
    expect(prompt).toContain("Adicionar à Tela de Início");
    const managerLayout = read("src/app/(manager)/layout.tsx");
    expect(managerLayout).toContain("<InstallPrompt />");
    expect(managerLayout).toContain("<GlobalOrderAlert");
  });
});

describe("PWA — manifest do cardápio por restaurante", () => {
  it("nome/slug/logo/cor do tenant, start e scope no próprio cardápio", () => {
    const m = buildMenuManifest({
      name: "Cantina Teste",
      slug: "cantina-teste",
      logoUrl: "https://exemplo.test/logo.png",
      primaryColor: "#B45309",
    });
    expect(m.name).toBe("Cantina Teste");
    expect(m.start_url).toBe("/menu/cantina-teste");
    expect(m.scope).toBe("/menu/cantina-teste");
    expect(m.display).toBe("standalone");
    expect(m.theme_color).toBe("#b45309");
    expect(m.icons[0].src).toBe("https://exemplo.test/logo.png");
    expect(m.icons.some((i) => i.purpose === "maskable")).toBe(true);
  });

  it("sem logo/cor válida: base KataGrowth e cor padrão, nunca quebra", () => {
    const m = buildMenuManifest({ name: "  ", slug: "x", logoUrl: null, primaryColor: "vermelho" });
    expect(m.name).toBe("Cardápio");
    expect(m.theme_color).toBe("#146c3e");
    expect(m.icons.map((i) => i.sizes)).toContain("512x512");
  });

  it("rota Edge lê só visões públicas e cardápio aponta para o manifest do tenant", () => {
    const route = read("src/app/menu/[domain]/manifest.webmanifest/route.ts");
    expect(route).toContain('export const runtime = "edge"');
    expect(route).toContain("loadMenuManifestInfo");
    expect(route).toContain("application/manifest+json");
    const service = read("src/modules/menu/service.ts");
    expect(service).toContain("loadMenuManifestInfo");
    expect(service).toContain('from("public_menu_branding")');
    const page = read("src/app/menu/[domain]/page.tsx");
    expect(page).toContain("/manifest.webmanifest`");
    expect(page).toContain("generateMetadata");
  });
});
