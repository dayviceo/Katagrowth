// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createSessionClient } from "@/lib/supabase/server";
import { listLeads } from "@/modules/support/service";
import { LEAD_STAGE_LABELS, leadStageSchema } from "@/modules/support/schemas";
import { createLeadAction, updateLeadAction } from "@/app/(master)/master/leads/actions";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados inválidos: revise os campos do formulário.",
  save: "Não foi possível salvar. Verifique se a migration 0012 (politica de escrita de leads) foi aplicada no banco.",
};

const STAGES = leadStageSchema.options;

/**
 * DAYVI MASTER - CRM de leads (Fase 3).
 * Lista, cria e muda o estágio / próxima acao. Leads ainda sem tenant
 * (tenant_id null) sao contatos comerciais, não clientes.
 */
export default async function LeadsPage({ searchParams }: { searchParams: { error?: string } }) {
  const supabase = createSessionClient();
  const leads = await listLeads(supabase);
  const errorMessage = searchParams.error ? ERROR_MESSAGES[searchParams.error] : null;

  return (
    <div className={`${pageIdentityClass("platform")} flex flex-col gap-4`}>
      <IdentityHeader
        identity="platform"
        title="Leads"
        subtitle="CRM comercial da plataforma: contato, estágio e próxima ação de cada restaurante em negociação."
      >
        <span className="kg-chip border-brand-200 bg-brand-50 text-brand-900">{leads.length} lead(s)</span>
      </IdentityHeader>

      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}

      <Card className="border-l-4 border-l-brand-800 p-4">
        <h2 className="kg-section-title">Novo lead</h2>
        <form action={createLeadAction} className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="kg-label">
            Nome
            <Input name="name" required minLength={2} maxLength={120} placeholder="Nome do restaurante ou contato" />
          </label>
          <label className="kg-label">
            Contato
            <Input name="contact" required minLength={3} maxLength={160} placeholder="Telefone, e-mail ou @instagram" />
          </label>
          <label className="kg-label">
            Origem
            <Input name="source" maxLength={80} placeholder="Ex.: indicação, Instagram, visita" />
          </label>
          <label className="kg-label">
            Próxima acao
            <Input name="next_action" maxLength={200} placeholder="Ex.: ligar na segunda-feira" />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit">Cadastrar lead</Button>
          </div>
        </form>
      </Card>

      <Card className="p-4">
        <h2 className="kg-section-title">Todos os leads ({leads.length})</h2>
        {leads.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum lead cadastrado ainda. Cadastre o primeiro contato comercial no formulário acima.</EmptyState></div>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {leads.map((lead) => (
              <li key={lead.id} className="rounded-2xl border border-ink-100 bg-cream-50 p-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-800 text-sm font-extrabold text-white">
                    {lead.name.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                  <span className="font-bold text-ink-950">{lead.name}</span>
                  <Badge tone="brand">{LEAD_STAGE_LABELS[lead.stage as keyof typeof LEAD_STAGE_LABELS] ?? lead.stage}</Badge>
                  <span className="text-sm text-ink-600">{lead.contact}</span>
                  <span className="text-xs text-ink-500">origem: {lead.source ?? "—"}</span>
                  <span className="ml-auto text-xs tabular-nums text-ink-500">criado em {formatDateTime(lead.created_at)}</span>
                </div>
                {lead.next_action && (
                  <p className="mt-2.5 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
                    Próxima ação: {lead.next_action}
                  </p>
                )}
                <form action={updateLeadAction} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={lead.id} />
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    Estágio
                    <Select name="stage" defaultValue={lead.stage} className="w-44">
                      {STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {LEAD_STAGE_LABELS[stage]}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="flex min-w-52 flex-1 flex-col gap-1 text-xs font-medium">
                    Próxima acao
                    <Input name="next_action" defaultValue={lead.next_action ?? ""} maxLength={200} />
                  </label>
                  <Button type="submit" variant="secondary">
                    Atualizar
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
