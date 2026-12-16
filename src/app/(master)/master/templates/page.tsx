// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createSessionClient } from "@/lib/supabase/server";
import { listTemplates, listAllTenantDomains } from "@/modules/branding/service";
import { listTenants } from "@/modules/tenancy/service";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { formatDateTime } from "@/lib/format";

/**
 * DAYVI MASTER - templates e domínios (Fase 3): somente leitura.
 * Nenhuma ativação de domínio ou mudança no Cloudflare acontece aqui.
 */
export default async function TemplatesPage() {
  const supabase = createSessionClient();
  const [templates, domains, tenants] = await Promise.all([
    listTemplates(supabase),
    listAllTenantDomains(supabase),
    listTenants(supabase),
  ]);
  const tenantNameById = new Map(tenants.map((t) => [t.id, t.name]));

  return (
    <div className={`${pageIdentityClass("platform")} flex flex-col gap-4`}>
      <IdentityHeader
        identity="platform"
        title="Templates e domínios"
        subtitle="Catálogo de templates e domínios dos clientes. Somente leitura nesta fase — nada é ativado por esta tela."
      >
        <div className="flex flex-wrap gap-2">
          <span className="kg-chip border-brand-200 bg-brand-50 text-brand-900">{templates.length} template(s)</span>
          <span className="kg-chip border-brand-200 bg-brand-50 text-brand-900">{domains.length} domínio(s)</span>
        </div>
      </IdentityHeader>

      <Card className="p-4">
        <h2 className="kg-section-title">Templates ({templates.length})</h2>
        {templates.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum template cadastrado no banco.</EmptyState></div>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {templates.map((template) => (
              <li key={template.id} className="rounded-2xl border border-ink-100 bg-cream-50 p-4">
                <p className="flex flex-wrap items-center gap-2 font-bold text-ink-950">
                  {template.name}
                  {template.is_active ? <Badge tone="brand">Ativo</Badge> : <Badge>Inativo</Badge>}
                </p>
                <p className="mt-1 font-mono text-xs text-ink-500">slug: {template.slug}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-600">
                  {(template.base_config as { description?: string }).description ?? "Sem descrição."}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="kg-section-title">Domínios dos clientes ({domains.length})</h2>
        {domains.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum domínio cadastrado.</EmptyState></div>
        ) : (
          <ul className="mt-2 divide-y divide-ink-50 text-sm">
            {domains.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="break-all font-mono text-[13px] font-semibold text-ink-800">{d.domain}</span>
                <span className="font-medium text-ink-700">{tenantNameById.get(d.tenant_id) ?? "Cliente removido"}</span>
                <Badge>{d.type}</Badge>
                {d.verified_at ? (
                  <Badge tone="brand">verificado em {formatDateTime(d.verified_at)}</Badge>
                ) : (
                  <Badge tone="amber">não verificado</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs leading-relaxed text-ink-500">
          Fase 7: o restaurante solicita domínio personalizado no Manager
          (type=custom, não verificado). A ativação continua manual e
          futura — DNS/Cloudflare não são configurados por esta tela, e
          subdomínio katagrowth.com.br ainda não resolve. Nada é alterado
          por esta tela.
        </p>
      </Card>
    </div>
  );
}
