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
  save: "Não foi possível salvar agora. Tente de novo em alguns instantes.",
};

const STAGES = leadStageSchema.options;

/**
 * DAYVI MASTER - CRM de leads (Fase 3).
 * Lista, cria e muda o estágio / próxima ação. Leads ainda sem tenant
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
        title="Interessados"
        subtitle="Restaurantes em negociação: contato, estágio e próxima ação de cada um."
      >
        <span className="kg-chip max-w-full border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{leads.length} interessado(s)</span>
      </IdentityHeader>

      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}

      <Card className="kg-rise kg-rise-1">
        <h2 className="kg-section-title">Novo interessado</h2>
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
            Próxima ação
            <Input name="next_action" maxLength={200} placeholder="Ex.: ligar na segunda-feira" />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" className="min-h-11 w-full text-base sm:w-auto">Cadastrar lead</Button>
          </div>
        </form>
      </Card>

      <Card className="kg-rise kg-rise-2">
        <h2 className="kg-section-title">Todos os leads ({leads.length})</h2>
        {leads.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum lead cadastrado ainda. Cadastre o primeiro contato comercial no formulário acima.</EmptyState></div>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {leads.map((lead) => (
              <li key={lead.id} className="min-w-0 rounded-[var(--kg-radius-lg)] border border-[var(--kg-border)] bg-[var(--kg-surface-2)] p-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full kg-active text-base font-extrabold">
                    {lead.name.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                  <span className="break-words text-base font-bold text-[var(--kg-text)]">{lead.name}</span>
                  <Badge>{LEAD_STAGE_LABELS[lead.stage as keyof typeof LEAD_STAGE_LABELS] ?? lead.stage}</Badge>
                  <span className="break-all text-base text-[var(--kg-muted)]">{lead.contact}</span>
                  <span className="text-sm text-[var(--kg-muted)]">origem: {lead.source ?? "—"}</span>
                  <span className="text-sm tabular-nums text-[var(--kg-muted)] sm:ml-auto">criado em {formatDateTime(lead.created_at)}</span>
                </div>
                {lead.next_action && (
                  <p className="mt-2.5 break-words rounded-xl border border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] px-3.5 py-2.5 text-base font-semibold text-[var(--kg-status-new-fg)]">
                    Próxima ação: {lead.next_action}
                  </p>
                )}
                <form action={updateLeadAction} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={lead.id} />
                  <label className="kg-label min-w-0 flex-1 basis-48 sm:flex-none">
                    Estágio
                    <Select name="stage" defaultValue={lead.stage} className="w-full sm:w-52">
                      {STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {LEAD_STAGE_LABELS[stage]}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="kg-label min-w-0 flex-1 basis-56">
                    Próxima ação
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
