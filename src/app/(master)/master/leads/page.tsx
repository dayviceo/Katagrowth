// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createSessionClient } from "@/lib/supabase/server";
import { listLeads } from "@/modules/support/service";
import { LEAD_STAGE_LABELS, leadStageSchema } from "@/modules/support/schemas";
import { createLeadAction, updateLeadAction } from "@/app/(master)/master/leads/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados invalidos: revise os campos do formulario.",
  save: "Nao foi possivel salvar. Verifique se a migration 0012 (politica de escrita de leads) foi aplicada no banco.",
};

const STAGES = leadStageSchema.options;

/**
 * DAYVI MASTER - CRM de leads (Fase 3).
 * Lista, cria e muda o estagio / proxima acao. Leads ainda sem tenant
 * (tenant_id null) sao contatos comerciais, nao clientes.
 */
export default async function LeadsPage({ searchParams }: { searchParams: { error?: string } }) {
  const supabase = createSessionClient();
  const leads = await listLeads(supabase);
  const errorMessage = searchParams.error ? ERROR_MESSAGES[searchParams.error] : null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Leads</h1>
        <p className="mt-1 text-sm text-neutral-600">CRM comercial da plataforma.</p>
      </div>

      {errorMessage && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{errorMessage}</p>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">Novo lead</h2>
        <form action={createLeadAction} className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Nome
            <Input name="name" required minLength={2} maxLength={120} placeholder="Nome do restaurante ou contato" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Contato
            <Input name="contact" required minLength={3} maxLength={160} placeholder="Telefone, e-mail ou @instagram" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Origem
            <Input name="source" maxLength={80} placeholder="Ex.: indicacao, Instagram, visita" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Proxima acao
            <Input name="next_action" maxLength={200} placeholder="Ex.: ligar na segunda-feira" />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit">Cadastrar lead</Button>
          </div>
        </form>
      </Card>

      <Card>
        <h2 className="font-semibold">Todos os leads ({leads.length})</h2>
        {leads.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">Nenhum lead cadastrado ainda.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-4">
            {leads.map((lead) => (
              <li key={lead.id} className="rounded-lg border border-neutral-200 p-3">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-medium">{lead.name}</span>
                  <span className="text-sm text-neutral-600">{lead.contact}</span>
                  <span className="text-xs text-neutral-500">origem: {lead.source ?? "—"}</span>
                  <span className="text-xs text-neutral-500">criado em {formatDateTime(lead.created_at)}</span>
                </div>
                <form action={updateLeadAction} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={lead.id} />
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    Estagio
                    <Select name="stage" defaultValue={lead.stage} className="w-44">
                      {STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {LEAD_STAGE_LABELS[stage]}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="flex min-w-52 flex-1 flex-col gap-1 text-xs font-medium">
                    Proxima acao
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
