import type { Config } from "tailwindcss";

/**
 * KataGrowth design tokens (retrabalho UX/UI 2026-12-16).
 * Plataforma: verde KataGrowth como acento; tinta verde-escura para
 * navegacao/operacao; fundo creme quente no Manager. O cardapio
 * publico continua mandado pela cor do restaurante (--menu-primary).
 */
const config: Config = {
  content: ["./src/app/**/*.{js,ts,jsx,tsx,mdx}", "./src/components/**/*.{js,ts,jsx,tsx,mdx}", "./src/modules/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eefbf3", 100: "#d7f5e3", 200: "#b2ebc9", 300: "#7ed9a6",
          400: "#45bf7f", 500: "#22a35f", 600: "#15824c", 700: "#12683e",
          800: "#105333", 900: "#0d442b",
        },
        ink: {
          50: "#f4f7f5", 100: "#e6ede9", 200: "#cbd8d1", 300: "#a7bcb0",
          400: "#7d988a", 500: "#5f7c6d", 600: "#4a6357", 700: "#3c5047",
          800: "#22352c", 900: "#14241c", 950: "#0b1711",
        },
        cream: { 50: "#fffdf8", 100: "#faf6ec", 200: "#f3ead8" },
        accent: { 400: "#ffb020", 500: "#f59e0b", 600: "#d97706" },
      },
      fontFamily: {
        sans: ["system-ui", "-apple-system", "'Segoe UI'", "Roboto", "'Helvetica Neue'", "Arial", "sans-serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgb(20 36 28 / 0.05), 0 8px 24px -12px rgb(20 36 28 / 0.18)",
        pop: "0 12px 40px -12px rgb(20 36 28 / 0.35)",
        glow: "0 8px 24px -8px rgb(21 130 76 / 0.55)",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } },
        "alert-pulse": { "0%,100%": { transform: "scale(1)" }, "50%": { transform: "scale(1.015)" } },
      },
      animation: {
        "fade-up": "fade-up .35s ease both",
        "alert-pulse": "alert-pulse 1.1s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
