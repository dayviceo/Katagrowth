// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { headers } from "next/headers";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { listTenantDomains } from "@/modules/qr/service";
import { menuUrl, resolvePublicOrigin } from "@/modules/qr/url";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cancelDomainAction, requestDomainAction } from "@/app/(manager)/manager/domains/actions";

/**
 * FOOD MANAGER - Domínios (Fase 7).
 * Estado honesto: o link que funciona hoje e o da origem pública
 * (pages.dev/menu/<slug>). O subdomínio <slug>.katagrowth.com.br
 * esta registrado, mas ainda NAO resolve — falta a configuração
 * de DNS/Cloudflare, que e uma decisao e um passo futuros (D4).
 * Domínio personalizado pode ser SOLICITADO aqui; nada e ativado
 * automaticamente.
 */

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Informe um domínio válido seu, ex.: cardápio.meu-restaurante.com.br (sem https:// e sem caminho).",
  duplicate: "Esse domínio já está registrado para o seu restaurante.",
  limit: "Limite de domínios personalizados do seu plano atingido. Fale com o operador da plataforma (DAYVI MASTER).",
  save: "Não foi possível salvar. Tente de novo — o domínio pode já estar em uso por outro restaurante.",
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
    <div className={`${pageIdentityClass("technical")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="technical"
        title="Domínios"
        subtitle="O endereço do seu cardápio público e o estado real de cada domínio — sem promessa: o selo mostra o que já funciona."
      >
        <div className="flex max-w-full flex-wrap gap-2">
          <span className="kg-chip max-w-full border-ink-200 bg-white text-ink-800">
            Personalizados: {customDomains.length} de {plan.limits.max_custom_domains}
          </span>
          <span className="kg-chip max-w-full border-ink-200 bg-white text-ink-800">
            Plano: {plan.planName ?? "Food Start (padrão)"}
          </span>
        </div>
      </IdentityHeader>

      {searchParams.saved === "1" && <p className="kg-alert-ok" role="status">Salvo.</p>}
      {searchParams.error && (
        <p className="kg-alert-error" role="alert">{ERROR_MESSAGES[searchParams.error] ?? ERROR_MESSAGES.save}</p>
      )}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">
          Seu cargo ({manager.role}) é somente leitura. Apenas o dono ou o gerente solicitam domínios.
        </p>
      )}

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="kg-section-title">Link que funciona hoje</h2>
          <Badge tone="brand">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-600" /> Ativo — use este
          </Badge>
        </div>
        <p className="mt-3 break-all rounded-2xl bg-ink-900 px-4 py-3 font-mono text-base">
          <a href={workingUrl} target="_blank" rel="noreferrer" className="font-semibold text-white underline underline-offset-4">
            {workingUrl}
          </a>
        </p>
        <p className="mt-2 text-base leading-relaxed text-ink-700">
          É este endereço que os QR Codes usam e que você pode divulgar agora.
        </p>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="kg-section-title">Subdomínio da plataforma</h2>
          {subdomain ? (
            <Badge tone="amber">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-600" /> Registrado · ainda não ativo
            </Badge>
          ) : (
            <Badge>Não registrado</Badge>
          )}
        </div>
        {subdomain ? (
          <>
            <p className="mt-3 break-all rounded-2xl border border-dashed border-ink-300 bg-cream-100 px-4 py-3 font-mono text-base font-semibold text-ink-950">{subdomain.domain}</p>
            <p className="mt-2 text-base leading-relaxed text-ink-700">
              Esse endereço ainda não abre: falta a configuração de DNS da plataforma (katagrowth.com.br), que é um
              passo futuro do operador. Até lá, use o link acima — não divulgue o subdomínio ainda.
            </p>
          </>
        ) : (
          <div className="mt-3">
            <EmptyState>
              Nenhum subdomínio registrado para este restaurante ainda. O operador da plataforma registra o
              subdomínio {"<slug>"}.katagrowth.com.br; a ativação depende da configuração de DNS futura.
            </EmptyState>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="kg-section-title">Domínio personalizado</h2>
        <p className="mt-2 text-base leading-relaxed text-ink-700">
          Você pode solicitar o uso de um domínio seu (ex.: cardápio.meu-restaurante.com.br). A solicitação fica
          registrada; a ativação não é automática — o operador confirma o plano, orienta o DNS no seu provedor e
          só depois o domínio passa a abrir o cardápio.
        </p>

        {customDomains.length === 0 ? (
          <div className="mt-4">
            <EmptyState>Nenhum domínio personalizado solicitado ainda.</EmptyState>
          </div>
        ) : (
          <ul className="mt-4 flex flex-col gap-2 text-base">
            {customDomains.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-ink-200 bg-white px-4 py-3">
                <span className="min-w-0 break-all font-mono font-semibold text-ink-950">{d.domain}</span>
                {d.verified_at ? (
                  <Badge tone="brand">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-600" /> Verificado
                  </Badge>
                ) : (
                  <Badge tone="amber">
                    <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-600" /> Solicitado · aguardando ativação do operador
                  </Badge>
                )}
                {canWrite && !d.verified_at && (
                  <form action={cancelDomainAction} className="ml-auto">
                    <input type="hidden" name="domain_id" value={d.id} />
                    <Button type="submit" variant="secondary">
                      Cancelar solicitação
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {canWrite &&
          (plan.limits.max_custom_domains === 0 ? (
            <p className="mt-4 text-base leading-relaxed text-ink-700">
              Domínio personalizado não está incluído no seu plano atual. Fale com o operador da plataforma
              (DAYVI MASTER) sobre os planos Grow e Pro.
            </p>
          ) : (
            <form action={requestDomainAction} className="mt-4 flex flex-wrap items-end gap-3">
              <label className="kg-label min-w-0 flex-1 basis-64">
                Seu domínio
                <Input name="domain" type="text" placeholder="cardápio.meu-restaurante.com.br" required className="w-full" />
              </label>
              <Button type="submit" disabled={atLimit}>
                {atLimit ? "Limite atingido" : "Solicitar domínio"}
              </Button>
            </form>
          ))}
      </Card>
    </div>
  );
}
