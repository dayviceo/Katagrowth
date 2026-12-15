/** @type {import('next').NextConfig} */
const nextConfig = {
  // D1: hospedagem-alvo Cloudflare Pages/Workers (validado com o adaptador
  // @cloudflare/next-on-pages; producao em katagrowth.pages.dev).
  reactStrictMode: true,
  experimental: {
    serverActions: {
      // Uploads de logo/banner/foto prometem ate 5 MB na tela (Fase 6);
      // o padrao do Next e 1 MB e recusava em silencio arquivos maiores.
      bodySizeLimit: "6mb",
    },
  },
};
export default nextConfig;
