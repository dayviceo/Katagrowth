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
        title="Modelos e domínios"
        subtitle="Modelos de cardápio e domínios dos clientes. Somente leitura — nada é ativado por esta tela."
      >
        <div className="flex max-w-full flex-wrap gap-2">
          <span className="kg-chip max-w-full border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{templates.length} template(s)</span>
          <span className="kg-chip max-w-full border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{domains.length} domínio(s)</span>
        </div>
      </IdentityHeader>

      <Card className="kg-rise kg-rise-1">
        <h2 className="kg-section-title">Templates ({templates.length})</h2>
        {templates.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum template cadastrado no banco.</EmptyState></div>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {templates.map((template) => (
              <li key={template.id} className="min-w-0 rounded-[var(--kg-radius-lg)] border border-[var(--kg-border)] bg-[var(--kg-surface-2)] p-4">
                <p className="flex flex-wrap items-center gap-2 break-words text-base font-bold text-[var(--kg-text)]">
                  {template.name}
                  {template.is_active ? <Badge tone="brand">Ativo</Badge> : <Badge>Inativo</Badge>}
                </p>
                <p className="mt-1 break-all font-mono text-sm text-[var(--kg-muted)]">slug: {template.slug}</p>
                <p className="mt-1.5 text-base leading-relaxed text-[var(--kg-muted)]">
                  {(template.base_config as { description?: string }).description ?? "Sem descrição."}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="kg-rise kg-rise-2">
        <h2 className="kg-section-title">Domínios dos clientes ({domains.length})</h2>
        {domains.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum domínio cadastrado.</EmptyState></div>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--kg-border)] text-base">
            {domains.map((d) => (
              <li key={d.id} className="-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-2 transition-colors hover:bg-[var(--kg-surface-2)] py-2.5">
                <span className="min-w-0 break-all font-mono text-sm font-semibold text-[var(--kg-text)]">{d.domain}</span>
                <span className="break-words font-medium text-[var(--kg-text)]">{tenantNameById.get(d.tenant_id) ?? "Cliente removido"}</span>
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
        <p className="mt-3 text-sm leading-relaxed text-[var(--kg-muted)]">
          O restaurante solicita o domínio personalizado no painel dele. A
          ativação continua manual, feita pela equipe da plataforma — nada
          é alterado por esta tela.
        </p>
      </Card>
    </div>
  );
}
