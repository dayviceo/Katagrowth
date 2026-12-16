// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { listOwnTickets } from "@/modules/support/service";
import { formatDateTime } from "@/lib/format";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createTicketAction } from "@/app/(manager)/manager/support/actions";

/**
 * FOOD MANAGER - Suporte (Fase 4).
 * Abrir chamado e listar os chamados do restaurante. A resposta do
 * operador chega pelo Master (Fase 3 já lista os chamados); não ha
 * chat em tempo real nesta fase.
 */
export default async function SupportPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const tickets = await listOwnTickets(client, manager.tenantId);

  return (
    <div className={`${pageIdentityClass("chat")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="chat"
        title="Suporte"
        subtitle="Abra um chamado para o operador da plataforma e acompanhe suas conversas aqui."
      >
        <span className="kg-chip border-cyan-200 bg-cyan-50 text-cyan-900">{tickets.length} chamado(s)</span>
      </IdentityHeader>

      {searchParams.error && (
        <p className="kg-alert-error" role="alert">Não foi possível abrir o chamado. Confira os campos e tente de novo.</p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-5">
      <Card className="border-l-4 border-l-cyan-600 lg:col-span-2">
        <h2 className="kg-section-title">Novo chamado</h2>
        <form action={createTicketAction} className="mt-3 flex flex-col gap-3">
          <label className="kg-label">
            Assunto
            <Input name="subject" required minLength={3} maxLength={160} placeholder="Ex.: Não consigo subir foto do produto" />
          </label>
          <label className="kg-label">
            Mensagem
            <textarea
              name="message"
              required
              minLength={3}
              maxLength={2000}
              rows={4}
              placeholder="Descreva o problema com o máximo de detalhes."
              className="w-full kg-input"
            />
          </label>
          <Button type="submit" className="self-start">
            Abrir chamado
          </Button>
        </form>
      </Card>

      <Card className="lg:col-span-3">
        <h2 className="kg-section-title">Meus chamados ({tickets.length})</h2>
        {tickets.length === 0 ? (
          <div className="mt-3">
            <EmptyState>Nenhum chamado aberto ainda. Precisou de ajuda? Escreva no formulário ao lado e o operador da plataforma responde por aqui.</EmptyState>
          </div>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {tickets.map((t) => (
              <li key={t.id} className="flex items-start gap-3">
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-cyan-700 text-sm font-extrabold text-white shadow-soft">
                  {t.subject.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-bold text-ink-950">
                    {t.subject}
                    <Badge tone="blue">{t.status}</Badge>
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap rounded-3xl rounded-tl-md bg-cyan-50 px-4 py-3 text-sm leading-relaxed text-ink-800">
                    {t.message}
                  </p>
                  <p className="mt-1.5 text-xs tabular-nums text-ink-500">{formatDateTime(t.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      </div>
    </div>
  );
}
