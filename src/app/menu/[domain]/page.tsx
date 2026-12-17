// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import type { Metadata } from "next";
import { headers } from "next/headers";
import { MenuBrowser } from "@/modules/menu/components/MenuBrowser";
import { loadMenu, loadMenuManifestInfo, resolveTenantIdentifier } from "@/modules/menu/service";
import { siteOrigin } from "@/lib/site";
import { menuCanonicalUrl } from "@/modules/seo/discovery";
import { buildRestaurantJsonLd, serializeJsonLd } from "@/modules/seo/restaurant";

/**
 * FOOD MENU - página pública do cardápio (Fase 5).
 * Sem login de consumidor: le somente as visoes public_menu_* com a
 * anon key (ver src/modules/menu/service.ts). O restaurante é resolvido
 * pelo slug do subdominio (header x-tenant-slug do middleware) ou pelo
 * parâmetro /menu/[domain] (slug ou domínio). Domínio desconhecido ou
 * restaurante não publicado -> página "não encontrado", nunca 500.
 * Falha de leitura no banco -> página "indisponível", nunca 500.
 *
 * Cache: a página é revalidada a cada 5 minutos por tenant. A
 * revalidação sob demanda quando o catálogo muda NÃO existe ainda
 * (fase posterior) - uma mudança no Manager pode levar até 5 minutos
 * para aparecer no Menu.
 */
export const revalidate = 300;

/**
 * Manifest instalável por restaurante: o cardápio aponta para o
 * manifest dinâmico do próprio tenant (nome/logo/cor dele), não para
 * o manifest do painel (/manager). O título da aba também é do
 * restaurante ("Nome — Cardápio"): a marca da plataforma fica só no
 * crédito discreto do rodapé, nunca competindo com a do cliente.
 * Restaurante desconhecido ou falha de leitura -> título genérico,
 * sem inventar nome.
 */
export async function generateMetadata({ params }: { params: { domain: string } }): Promise<Metadata> {
  const identifier = resolveTenantIdentifier(headers().get("x-tenant-slug"), params.domain);
  let info: Awaited<ReturnType<typeof loadMenuManifestInfo>> = null;
  try {
    info = await loadMenuManifestInfo(identifier);
  } catch {
    info = null;
  }
  const manifest = `/menu/${encodeURIComponent(identifier)}/manifest.webmanifest`;
  if (!info) {
    // Não encontrado/indisponível: título genérico, sem inventar nome,
    // sem canonical e fora do índice (nunca indexar o estado de erro).
    return {
      title: "Cardápio",
      description:
        "Cardápio digital do restaurante — veja categorias, produtos e preços e peça pelo celular.",
      manifest,
      robots: { index: false, follow: false },
    };
  }
  const title = `${info.name} — Cardápio`;
  const description = `Cardápio de ${info.name} — veja categorias, produtos e preços e peça pelo celular.`;
  // Canônica sempre limpa pelo slug (sem ?mesa=/?qr= do QR da mesa),
  // mesmo quando o acesso veio por domínio personalizado.
  const canonical = menuCanonicalUrl(siteOrigin(), info.slug);
  const image = info.bannerUrl ?? info.logoUrl;
  return {
    title,
    description,
    manifest,
    alternates: { canonical },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: info.name,
      title,
      description,
      url: canonical,
      ...(image ? { images: [{ url: image, alt: info.name }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

function MenuStateShell({
  icon,
  title,
  children,
}: {
  icon: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-[var(--kg-bg)] text-[var(--kg-text)]">
      <div className="mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col items-center justify-center px-5 py-10 text-center sm:py-16">
        <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-muted)] shadow-soft sm:h-20 sm:w-20" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-9 w-9 fill-current">
            <path d={icon} />
          </svg>
        </span>
        <h1 className="kg-title mt-6">{title}</h1>
        {children}
        <p className="mt-7 w-full sm:w-auto">
          <a
            href="/"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--kg-primary)] px-6 text-center text-base font-bold text-[var(--kg-on-primary)] transition-colors hover:bg-[var(--kg-primary-hover)] active:scale-[0.98] sm:w-auto"
          >
            Voltar para a KataGrowth
          </a>
        </p>
      </div>
    </main>
  );
}

function MenuNotFound({ identifier }: { identifier: string }) {
  return (
    <MenuStateShell
      icon="M11 4a7 7 0 1 0 4.9 12.3l4.4 4.4 1.7-1.7-4.4-4.4A7 7 0 0 0 11 4Zm0 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z"
      title="Restaurante não encontrado"
    >
      <p className="mt-3 break-words text-base leading-relaxed text-[var(--kg-muted)]">
        Não encontramos um restaurante publicado para{" "}
        <span className="break-all rounded-md bg-[var(--kg-surface-2)] px-1.5 py-0.5 font-mono text-sm font-semibold text-[var(--kg-text)]">
          {identifier}
        </span>
        .
      </p>
      <p className="mt-2 text-base text-[var(--kg-muted)]">
        Confira o endereço digitado — ou o QR Code escaneado — e tente de novo.
      </p>
    </MenuStateShell>
  );
}

function MenuUnavailable() {
  return (
    <MenuStateShell
      icon="M12 2a10 10 0 1 0 10 10h-2.2A7.8 7.8 0 1 1 12 4.2c2 0 3.8.8 5.2 2L15 8.4h7V1.4l-2.6 2.6A10 10 0 0 0 12 2Z"
      title="Cardápio indisponível no momento"
    >
      <p className="mt-3 break-words text-base leading-relaxed text-[var(--kg-muted)]">
        Não foi possível carregar o cardápio agora. Aguarde alguns instantes e recarregue a página.
      </p>
    </MenuStateShell>
  );
}

export default async function MenuPage({
  params,
  searchParams,
}: {
  params: { domain: string };
  searchParams: { mesa?: string; qr?: string };
}) {
  const headerSlug = headers().get("x-tenant-slug");
  const identifier = resolveTenantIdentifier(headerSlug, params.domain);
  // QR de mesa: ?mesa=N&qr=TOKEN. Exibimos a mesa e o checkout nasce
  // em modo mesa; a validação do token é no servidor, ao criar o pedido.
  const mesaNumber = Number.parseInt(searchParams.mesa ?? "", 10);
  const tableNumber =
    Number.isInteger(mesaNumber) && mesaNumber >= 1 && mesaNumber <= 9999 ? mesaNumber : null;
  let data: Awaited<ReturnType<typeof loadMenu>> = null;
  let loadFailed = false;
  try {
    data = await loadMenu(identifier);
  } catch {
    loadFailed = true;
  }
  if (!data) {
    return loadFailed ? <MenuUnavailable /> : <MenuNotFound identifier={identifier} />;
  }
  // A faixa "Mesa N" e fixa no MenuBrowser (menu, carrinho e checkout),
  // não só no topo ao abrir.
  // JSON-LD Restaurant/Menu só com dados reais do cardápio carregado
  // (serializeJsonLd escapa "</script>" de nome/descrição).
  const jsonLd = buildRestaurantJsonLd(data, siteOrigin());
  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      )}
      <MenuBrowser data={data} tableNumber={tableNumber} qrToken={typeof searchParams.qr === "string" ? searchParams.qr : null} />
    </>
  );
}
