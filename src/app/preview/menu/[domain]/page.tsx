export const runtime = "edge";
/** Sprint 1 preview real: Cliente 4 passos sobre o cardapio real.
 * Rota paralela - /menu/[domain] oficial intocado. */
import { headers } from "next/headers";
import { loadMenu, resolveTenantIdentifier } from "@/modules/menu/service";
import { PreviewMenu } from "@/modules/preview/PreviewMenu";

export default async function PreviewMenuPage({ params, searchParams }: {
  params: { domain: string }; searchParams: { mesa?: string; qr?: string };
}) {
  const identifier = resolveTenantIdentifier(headers().get("x-tenant-slug"), params.domain);
  const mesa = Number.parseInt(searchParams.mesa ?? "", 10);
  const tableNumber = Number.isInteger(mesa) && mesa >= 1 && mesa <= 9999 ? mesa : null;
  let data = null;
  try { data = await loadMenu(identifier); } catch { data = null; }
  if (!data) return <main className="pv-wrap"><h1>Cardápio não encontrado</h1>
    <p>Confira o endereço ou o QR escaneado.</p></main>;
  return <PreviewMenu data={data} tableNumber={tableNumber}
    qrToken={typeof searchParams.qr === "string" ? searchParams.qr : null} />;
}
