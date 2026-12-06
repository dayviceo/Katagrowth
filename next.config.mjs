/** @type {import('next').NextConfig} */
const nextConfig = {
  // D1: hospedagem-alvo Cloudflare Pages/Workers (a validar com o adaptador
  // @cloudflare/next-on-pages na etapa de deploy). Nenhum deploy foi feito
  // nesta fase; este ficheiro nao assume Vercel nem Cloudflare ainda.
  reactStrictMode: true,
};
export default nextConfig;
