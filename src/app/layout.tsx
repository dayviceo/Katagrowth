import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DAYVI FOOD",
  description: "Plataforma SaaS multi-tenant para restaurantes - cardapio digital, gestao e pedidos.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-white text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
