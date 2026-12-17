import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "@/modules/pwa/ServiceWorkerRegister";
import { THEME_INIT_SCRIPT } from "@/lib/theme/theme";
import { siteOrigin } from "@/lib/site";

export const metadata: Metadata = {
  // Base para canonical/OpenGraph relativos de todas as páginas
  // (NEXT_PUBLIC_SITE_URL válida ou fallback de produção).
  metadataBase: new URL(siteOrigin()),
  title: "KataGrowth",
  description: "Cardápio digital, pedidos e gestão para restaurantes.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "KataGrowth", statusBarStyle: "default" },
  // Search Console (opcional): código da tag HTML de verificação.
  // Não é segredo; sem a variável, nenhuma meta é emitida.
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } }
    : {}),
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f4ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1310" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="min-h-screen text-base antialiased">
        {/* Tema antes da pintura: escolha salva ou sistema, sem piscar. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
