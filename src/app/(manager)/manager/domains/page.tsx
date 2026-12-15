// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { headers } from "next/headers";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { listTenantDomains } from "@/modules/qr/service";
import { menuUrl, resolvePublicOrigin } from "@/modules/qr/url";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cancelDomainAction, requestDomainAction } from "@/app/(manager)/manager/domains/actions";

/**
 * FOOD MANAGER - Dominios (Fase 7).
 * Estado honesto: o link que funciona hoje e o da origem publica
 * (pages.dev/menu/<slug>). O subdominio <slug>.katagrowth.com.br
 * esta registrado, mas ainda NAO resolve — falta a configuracao
 * de DNS/Cloudflare, que e uma decisao e um passo futuros (D4).
 * Dominio personalizado pode ser SOLICITADO aqui; nada e ativado
 * automaticamente.
 */

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Informe um dominio valido seu, ex.: cardapio.meu-restaurante.com.br (sem https:// e sem caminho).",
  duplicate: "Esse dominio ja esta registrado para o seu restaurante.",
  limit: "Limite de dominios personalizados do seu plano atingido. Fale com o operador da plataforma (DAYVI MASTER).",
  save: "Nao foi possivel salvar. Tente de novo — o dominio pode ja estar em uso por outro restaurante.",
};

export default async function DomainsPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  const [domains, plan] = await Promise.all([
    listTenantDomains(client, manager.tenantId),
    getTenantPlanLimits(client, manager.tenant),
  ]);

  const headerList = headers();
  const origin = resolvePublicOrigin(
    process.env.NEXT_PUBLIC_SITE_URL,
    headerList.get("host"),
    headerList.get("x-forwarded-proto"),
  );
  const workingUrl = menuUrl(origin, manager.tenant.slug);
  const subdomain = domains.find((d) => d.type === "subdomain") ?? null;
  const customDomains = domains.filter((d) => d.type === "custom");
  const atLimit = customDomains.length >= plan.limits.max_custom_domains;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Dominios</h1>
        <p className="mt-1 text-sm text-neutral-600">
          O endereco do seu cardapio publico e o estado real de cada dominio.
        </p>
        <p className="mt-1 text-sm text-neutral-600">
          Plano atual: {plan.planName ?? "Food Start (padrao)"} · Dominios personalizados: {customDomains.length} de{" "}
          {plan.limits.max_custom_domains}
        </p>
      </div>

      {searchParams.saved === "1" && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">Salvo.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{ERROR_MESSAGES[searchParams.error] ?? ERROR_MESSAGES.save}</p>
        </Card>
      )}
      {!canWrite && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">
            Seu cargo ({manager.role}) e somente leitura. Apenas o dono ou o gerente solicitam dominios.
          </p>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">Link que funciona hoje</h2>
        <p className="mt-2 break-all text-sm">
          <a href={workingUrl} target="_blank" rel="noreferrer" className="font-semibold underline">
            {workingUrl}
          </a>
        </p>
        <p className="mt-2 text-sm text-neutral-600">
          E este endereco que os QR Codes usam e que voce pode divulgar agora.
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">Subdominio da plataforma</h2>
        {subdomain ? (
          <>
            <p className="mt-2 break-all text-sm font-medium">{subdomain.domain}</p>
            <p className="mt-2 text-sm text-neutral-600">
              Status: <strong>registrado, ainda nao ativo</strong>. Esse endereco ainda nao abre: falta a
              configuracao de DNS da plataforma (katagrowth.com.br), que e um passo futuro do operador. Ate la,
              use o link acima — nao divulgue o subdominio ainda.
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-neutral-600">
            Nenhum subdominio registrado para este restaurante ainda. O operador da plataforma registra o
            subdominio {"<slug>"}.katagrowth.com.br; a ativacao depende da configuracao de DNS futura.
          </p>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">Dominio personalizado</h2>
        <p className="mt-2 text-sm text-neutral-600">
          Voce pode solicitar o uso de um dominio seu (ex.: cardapio.meu-restaurante.com.br). A solicitacao fica
          registrada; a ativacao nao e automatica — o operador confirma o plano, orienta o DNS no seu provedor e
          so depois o dominio passa a abrir o cardapio.
        </p>

        {customDomains.length > 0 && (
          <ul className="mt-4 divide-y divide-neutral-100 text-sm">
            {customDomains.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="font-medium">{d.domain}</span>
                <span className="text-neutral-600">
                  {d.verified_at ? "verificado" : "solicitado — aguardando ativacao do operador"}
                </span>
                {canWrite && !d.verified_at && (
                  <form action={cancelDomainAction} className="ml-auto">
                    <input type="hidden" name="domain_id" value={d.id} />
                    <Button type="submit" variant="secondary" className="px-3 py-1.5 text-xs">
                      Cancelar solicitacao
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {canWrite &&
          (plan.limits.max_custom_domains === 0 ? (
            <p className="mt-4 text-sm text-neutral-600">
              Dominio personalizado nao esta incluido no seu plano atual. Fale com o operador da plataforma
              (DAYVI MASTER) sobre os planos Grow e Pro.
            </p>
          ) : (
            <form action={requestDomainAction} className="mt-4 flex flex-wrap items-end gap-3">
              <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
                Seu dominio
                <Input name="domain" type="text" placeholder="cardapio.meu-restaurante.com.br" required />
              </label>
              <Button type="submit" disabled={atLimit}>
                {atLimit ? "Limite atingido" : "Solicitar dominio"}
              </Button>
            </form>
          ))}
      </Card>
    </div>
  );
}
