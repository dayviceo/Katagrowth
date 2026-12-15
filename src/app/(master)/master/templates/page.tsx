// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createSessionClient } from "@/lib/supabase/server";
import { listTemplates, listAllTenantDomains } from "@/modules/branding/service";
import { listTenants } from "@/modules/tenancy/service";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";

/**
 * DAYVI MASTER - templates e dominios (Fase 3): somente leitura.
 * Nenhuma ativacao de dominio ou mudanca no Cloudflare acontece aqui.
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Templates e dominios</h1>
        <p className="mt-1 text-sm text-neutral-600">Catalogo de templates e dominios dos clientes. Somente leitura nesta fase.</p>
      </div>

      <Card>
        <h2 className="font-semibold">Templates ({templates.length})</h2>
        {templates.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">Nenhum template cadastrado no banco.</p>
        ) : (
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {templates.map((template) => (
              <li key={template.id} className="rounded-lg border border-neutral-200 p-3">
                <p className="font-medium">{template.name}</p>
                <p className="text-xs text-neutral-500">slug: {template.slug}</p>
                <p className="mt-1 text-sm text-neutral-600">
                  {(template.base_config as { description?: string }).description ?? "Sem descricao."}
                </p>
                <p className="mt-1 text-xs text-neutral-500">{template.is_active ? "Ativo" : "Inativo"}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">Dominios dos clientes ({domains.length})</h2>
        {domains.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">Nenhum dominio cadastrado.</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-100 text-sm">
            {domains.map((d) => (
              <li key={d.id} className="flex flex-wrap gap-x-4 py-2">
                <span className="font-medium">{d.domain}</span>
                <span className="text-neutral-600">{tenantNameById.get(d.tenant_id) ?? "Cliente removido"}</span>
                <span className="text-neutral-600">tipo: {d.type}</span>
                <span className="text-neutral-600">{d.verified_at ? `verificado em ${formatDateTime(d.verified_at)}` : "nao verificado"}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs leading-relaxed text-neutral-500">
          Fase 7: o restaurante solicita dominio personalizado no Manager
          (type=custom, nao verificado). A ativacao continua manual e
          futura — DNS/Cloudflare nao sao configurados por esta tela, e
          subdominio katagrowth.com.br ainda nao resolve. Nada e alterado
          por esta tela.
        </p>
      </Card>
    </div>
  );
}
