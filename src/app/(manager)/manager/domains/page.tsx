// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { headers } from "next/headers";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { listTenantDomains } from "@/modules/qr/service";
import { menuUrl, resolvePublicOrigin } from "@/modules/qr/url";
import { Badge, Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cancelDomainAction, requestDomainAction } from "@/app/(manager)/manager/domains/actions";

/**
 * FOOD MANAGER - Domínios (Fase 7).
 * Estado honesto: o link que funciona hoje e o da origem pública
 * (pages.dev/menu/<slug>). O subdomínio <slug>.katagrowth.com.br
 * esta registrado, mas ainda NAO resolve — falta a configuração
 * de DNS/Cloudflare, que e uma decisão e um passo futuros (D4).
 * Domínio personalizado pode ser SOLICITADO aqui; nada e ativado
 * automaticamente.
 */

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Informe um domínio válido seu, ex.: cardápio.meu-restaurante.com.br (sem https:// e sem caminho).",
  duplicate: "Esse domínio já está registrado para o seu restaurante.",
  limit: "Limite de domínios personalizados do seu plano atingido. Fale com a equipe da plataforma.",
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
        subtitle="Endereço do cardápio e estado de cada domínio."
      >
        <div className="flex max-w-full flex-wrap gap-2">
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
            Personalizados: {customDomains.length} de {plan.limits.max_custom_domains}
          </span>
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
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
          Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura. Apenas o dono ou o gerente solicitam domínios.
        </p>
      )}

      <Card className="kg-rise kg-rise-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="kg-section-title">Link que funciona hoje</h2>
          <Badge tone="brand">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--kg-primary)]" /> Ativo — use este
          </Badge>
        </div>
        <p className="mt-3 break-all rounded-2xl kg-active px-4 py-1 font-mono text-base">
          <a href={workingUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
            {workingUrl}
          </a>
        </p>
        <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
          É este endereço que os QR Codes usam e que você pode divulgar agora.
        </p>
      </Card>

      <Card className="kg-rise kg-rise-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="kg-section-title">Subdomínio da plataforma</h2>
          {subdomain ? (
            <Badge tone="amber">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--kg-status-new-dot)]" /> Registrado · ainda não ativo
            </Badge>
          ) : (
            <Badge>Não registrado</Badge>
          )}
        </div>
        {subdomain ? (
          <>
            <p className="mt-3 break-all rounded-2xl border border-dashed border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-4 py-3 font-mono text-base font-semibold text-[var(--kg-text)]">{subdomain.domain}</p>
            <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
              Esse endereço ainda não abre: falta a configuração do endereço pela equipe da plataforma.
              Até lá, use o link acima — não divulgue o subdomínio ainda.
            </p>
          </>
        ) : (
          <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">
            Nenhum subdomínio registrado ainda. A equipe da plataforma registra o endereço do seu
            restaurante e avisa quando ele estiver abrindo.
          </p>
        )}
      </Card>

      <Card className="kg-rise kg-rise-3">
        <h2 className="kg-section-title">Domínio personalizado</h2>
        <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
          Você pode solicitar o uso de um domínio seu (ex.: cardápio.meu-restaurante.com.br). A solicitação fica
          registrada; a ativação não é automática — a equipe da plataforma confirma o plano, orienta a configuração do endereço e
          só depois o domínio passa a abrir o cardápio.
        </p>

        {customDomains.length === 0 ? (
          <p className="kg-empty mt-4">Nenhum domínio personalizado solicitado ainda.</p>
        ) : (
          <ul className="mt-2 flex flex-col text-base">
            {customDomains.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--kg-border)] py-3 last:border-0">
                <span className="min-w-0 break-all font-mono font-semibold text-[var(--kg-text)]">{d.domain}</span>
                {d.verified_at ? (
                  <Badge tone="brand">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--kg-primary)]" /> Verificado
                  </Badge>
                ) : (
                  <Badge tone="amber">
                    <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--kg-status-new-dot)]" /> Solicitado · aguardando ativação do operador
                  </Badge>
                )}
                {canWrite && !d.verified_at && (
                  <form action={cancelDomainAction} className="w-full sm:ml-auto sm:w-auto">
                    <input type="hidden" name="domain_id" value={d.id} />
                    <Button type="submit" variant="secondary" className="w-full sm:w-auto">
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
            <p className="mt-4 text-base leading-relaxed text-[var(--kg-muted)]">
              Domínio personalizado não está incluído no seu plano atual. Fale com o operador da plataforma
              sobre os planos Grow e Pro.
            </p>
          ) : (
            <form action={requestDomainAction} className="mt-4 flex flex-wrap items-end gap-3">
              <label className="kg-label min-w-0 flex-1 basis-64">
                Seu domínio
                <Input name="domain" type="text" placeholder="cardápio.meu-restaurante.com.br" required className="w-full" />
              </label>
              <Button type="submit" disabled={atLimit} className="w-full sm:w-auto">
                {atLimit ? "Limite atingido" : "Solicitar domínio"}
              </Button>
            </form>
          ))}
      </Card>
    </div>
  );
}
