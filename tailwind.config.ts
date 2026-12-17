import type { Config } from "tailwindcss";

/**
 * KataGrowth design tokens — simplificacao minimalista 2026-12-16.
 * Base neutra unica: fundo claro limpo, tinta escura legivel e um
 * acento verde contido. Cor so onde comunica (status, acao principal,
 * erro/sucesso/alerta). Contraste medido (WCAG AA):
 * - ink-900 sobre fundo: 15.4:1 | ink-600 sobre branco: 8.1:1
 * - ink-500 (texto secundario) sobre branco: 6.3:1
 * - branco sobre brand-600 (botao principal): 6.5:1
 * O cardapio publico continua mandado pela cor do restaurante
 * (--menu-primary), sempre com texto protegido por contraste.
 */
const config: Config = {
  content: ["./src/app/**/*.{js,ts,jsx,tsx,mdx}", "./src/components/**/*.{js,ts,jsx,tsx,mdx}", "./src/modules/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef7f1", 100: "#d9ecdf", 200: "#b3d9c1", 300: "#7fbc97",
          400: "#3d9968", 500: "#1d7f4c", 600: "#146c3e", 700: "#0f5a33",
          800: "#0c4729", 900: "#093a21",
        },
        ink: {
          50: "#f2f4f2", 100: "#e4e9e5", 200: "#c9d3cc", 300: "#8a9a90",
          400: "#63756a", 500: "#52645a", 600: "#43544b", 700: "#33423a",
          800: "#223029", 900: "#17211c", 950: "#0e1511",
        },
        cream: { 50: "#f7f7f5", 100: "#f0f0ec", 200: "#e3e3dc" },
        accent: { 400: "#b45309", 500: "#92400e", 600: "#78350f" },
        /* Parte C: brasa = marcador da logo (uso gráfico/texto forte
           medido AA); papel/tinta nomeiam a base comanda. */
        brasa: { 400: "#f2a65a", 500: "#d9480f", 600: "#c2410c", 700: "#9a3412" },
        papel: { 50: "#f5f4ef", 100: "#efede4" },
      },
      fontFamily: {
        /* Sistema com intenção (sem fonte baixada): corpo legível,
           display apertado p/ títulos, mono p/ preço/comanda. */
        sans: ["system-ui", "-apple-system", "'Segoe UI'", "Roboto", "'Helvetica Neue'", "Arial", "sans-serif"],
        display: ["'Avenir Next'", "'Segoe UI'", "system-ui", "-apple-system", "Roboto", "Arial", "sans-serif"],
        mono: ["ui-monospace", "'SF Mono'", "'Cascadia Mono'", "Consolas", "'Roboto Mono'", "monospace"],
      },
      boxShadow: {
        soft: "0 1px 2px rgb(23 33 28 / 0.06)",
        pop: "6px 6px 0 rgb(23 33 28 / 0.08)",
        glow: "none",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0" }, to: { opacity: "1" } },
        "alert-pulse": { "0%,100%": { opacity: "1" }, "50%": { opacity: "0.92" } },
      },
      animation: {
        "fade-up": "fade-up .2s ease both",
        "alert-pulse": "alert-pulse 1.1s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
