// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import type { Metadata } from "next";
import { headers } from "next/headers";
import { MenuBrowser } from "@/modules/menu/components/MenuBrowser";
import { loadMenu, resolveTenantIdentifier } from "@/modules/menu/service";

/**
 * FOOD MENU - pagina publica do cardapio (Fase 5).
 * Sem login de consumidor: le somente as visoes public_menu_* com a
 * anon key (ver src/modules/menu/service.ts). O restaurante e resolvido
 * pelo slug do subdominio (header x-tenant-slug do middleware) ou pelo
 * parametro /menu/[domain] (slug ou dominio). Dominio desconhecido ou
 * restaurante nao publicado -> pagina "nao encontrado", nunca 500.
 * Falha de leitura no banco -> pagina "indisponivel", nunca 500.
 *
 * Cache: a pagina e revalidada a cada 5 minutos por tenant. A
 * revalidacao sob demanda quando o catalogo muda NAO existe ainda
 * (fase posterior) - uma mudanca no Manager pode levar ate 5 minutos
 * para aparecer no Menu.
 */
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Cardapio | KataGrowth",
  description: "Cardapio digital do restaurante - veja categorias, produtos e precos.",
};

function MenuNotFound({ identifier }: { identifier: string }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 text-center">
      <h1 className="text-2xl font-bold">Restaurante nao encontrado</h1>
      <p className="mt-4 text-neutral-600">
        Nao encontramos um restaurante publicado para &ldquo;<span className="font-mono">{identifier}</span>&rdquo;.
      </p>
      <p className="mt-2 text-sm text-neutral-500">
        Confira o endereco ou volte para a plataforma.
      </p>
      <p className="mt-6">
        <a href="/" className="font-semibold text-neutral-900 underline">
          Voltar para KataGrowth
        </a>
      </p>
    </main>
  );
}

function MenuUnavailable() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 text-center">
      <h1 className="text-2xl font-bold">Cardapio indisponivel no momento</h1>
      <p className="mt-4 text-neutral-600">
        Nao foi possivel carregar o cardapio agora. Tente de novo em alguns instantes.
      </p>
      <p className="mt-6">
        <a href="/" className="font-semibold text-neutral-900 underline">
          Voltar para KataGrowth
        </a>
      </p>
    </main>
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
  // em modo mesa; a validacao do token e no servidor, ao criar o pedido.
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
  return (
    <>
      {tableNumber !== null && (
        <div className="bg-neutral-900 px-4 py-2 text-center text-sm font-semibold text-white">
          Mesa {tableNumber}
        </div>
      )}
      <MenuBrowser data={data} tableNumber={tableNumber} qrToken={typeof searchParams.qr === "string" ? searchParams.qr : null} />
    </>
  );
}
