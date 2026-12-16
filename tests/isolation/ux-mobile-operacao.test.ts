import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isExpiredAssignment } from "@/modules/notifications/service";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

/**
 * Sprint UX/UI Mobile — Operação primeiro (2026-12-16):
 * screenshots do garçom mostraram overflow horizontal, cabeçalho
 * duplicado, cartão-herói antes da função, disponibilidade duplicada
 * e avisos vencidos parecendo urgentes. Testes estáticos travam as
 * correções estruturais; o visual final é o teste no celular dele.
 */

describe("overflow horizontal — raiz", () => {
  const globals = read("src/app/globals.css");
  it("html/body com overflow-x clip (sticky preservado)", () => {
    expect(globals).toMatch(/overflow-x:\s*clip/);
  });
  it("cartões e chips contidos com min-w-0", () => {
    expect(globals).toMatch(/\.kg-card \{[^}]*min-w-0/);
    expect(globals).toMatch(/\.kg-chip \{[^}]*min-w-0/);
  });
  it("selo da barra inferior dentro da borda", () => {
    const nav = read("src/components/manager/ManagerNav.tsx");
    expect(nav).toContain("right-1");
    expect(nav).not.toMatch(/-right-/);
  });
});

describe("navegação sem duplicação no mobile", () => {
  const layout = read("src/app/(manager)/layout.tsx");
  const nav = read("src/components/manager/ManagerNav.tsx");
  it("layout não renderiza chips de navegação no topo", () => {
    expect(layout).not.toContain('variant="chips"');
  });
  it("barra inferior tem folha Mais para o dono e direto para funções enxutas", () => {
    expect(nav).toContain("Mais");
    expect(nav).toMatch(/dialog|role="dialog"/);
  });
  it("e-mail não ocupa o cabeçalho mobile (fica acessível por aria/title)", () => {
    expect(layout).toMatch(/aria-label=/);
  });
});

describe("cabeçalho de página compacto no mobile", () => {
  const globals = read("src/app/globals.css");
  it("título mobile menor que desktop e subtítulo com clamp", () => {
    expect(globals).toMatch(/kg-id-title/);
    expect(globals).toMatch(/line-clamp/);
  });
  it("cozinha TV mantém leitura de longe", () => {
    expect(globals).toMatch(/kg-id-tv \.kg-id-title \{[^}]*text-\[30px\]/);
  });
});

describe("avisos — acentos e vencidos", () => {
  it("texto do push acentuado, sem 'estao/configuracao'", () => {
    const push = read("src/modules/notifications/components/PushSubscribe.tsx");
    expect(push).toContain("configuração");
    expect(push).not.toContain("estao <strong>pendentes de configuracao");
  });
  it("contagem natural de não lidos", () => {
    const page = read("src/app/(manager)/manager/notifications/page.tsx");
    expect(page).toContain("não lidos");
    expect(page).not.toContain("não lido(s)");
    expect(page).toContain("Expirado");
  });
  it("aviso de atribuição antigo é vencido; recente não", () => {
    const now = Date.parse("2026-12-16T20:00:00Z");
    const body = "Aceite em até 60 segundos na sua tela de trabalho.";
    expect(
      isExpiredAssignment(
        { type: "order_assigned", body, created_at: "2026-12-16T12:07:00Z" },
        now,
      ),
    ).toBe(true);
    expect(
      isExpiredAssignment(
        { type: "order_assigned", body, created_at: "2026-12-16T19:59:30Z" },
        now,
      ),
    ).toBe(false);
    expect(
      isExpiredAssignment(
        { type: "invite_accepted", body, created_at: "2026-12-16T12:07:00Z" },
        now,
      ),
    ).toBe(false);
  });
});

describe("operação primeiro", () => {
  it("garçom sem disponibilidade duplicada no cabeçalho da tela", () => {
    const screen = read("src/modules/team/components/DeliveryScreen.tsx");
    const occurrences = screen.split("Minha disponibilidade").length - 1;
    expect(occurrences).toBeLessThanOrEqual(2); // section + grupo aria, um controle só
  });
  it("convite de instalação não bloqueia ao abrir (atraso + faixa compacta)", () => {
    const prompt = read("src/modules/pwa/InstallPrompt.tsx");
    expect(prompt).toMatch(/3500|3_500|setTimeout/);
  });
});
