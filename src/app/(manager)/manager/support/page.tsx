// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { listOwnTickets } from "@/modules/support/service";
import { ticketStatusLabel } from "@/modules/support/types";
import { formatDateTime } from "@/lib/format";
import { Badge, Card } from "@/components/ui/card";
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
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  let loadError = false;
  const tickets = await listOwnTickets(client, manager.tenantId).catch(() => {
    loadError = true;
    return [];
  });

  return (
    <div className={`${pageIdentityClass("chat")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="chat"
        title="Suporte"
        subtitle="Abra um chamado e acompanhe aqui."
      >
        <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{tickets.length} chamado(s)</span>
      </IdentityHeader>

      {searchParams.saved && !searchParams.error && (
        <p className="kg-alert-ok" role="status">Chamado enviado. A resposta aparece aqui, em Meus chamados.</p>
      )}
      {searchParams.error && (
        <p className="kg-alert-error" role="alert">Não foi possível abrir o chamado. Confira os campos e tente de novo.</p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-5">
      <Card className="lg:col-span-2">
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
              className="kg-input w-full min-w-0"
            />
          </label>
          <Button type="submit" className="w-full sm:w-auto sm:self-start">
            Abrir chamado
          </Button>
        </form>
      </Card>

      <Card className="lg:col-span-3">
        <h2 className="kg-section-title">Meus chamados ({tickets.length})</h2>
        {loadError ? (
          <p className="kg-alert-error mt-3" role="alert">
            Não foi possível carregar seus chamados agora. Isso não quer dizer que não há chamados —
            recarregue a página em alguns instantes.
          </p>
        ) : tickets.length === 0 ? (
          <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">Nenhum chamado aberto ainda. Precisou de ajuda? Escreva no formulário acima e o operador responde por aqui.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {tickets.map((t) => (
              <li key={t.id} className="flex items-start gap-3">
                <span aria-hidden="true" className="kg-active flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-extrabold shadow-soft">
                  {t.subject.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 break-words text-base font-bold text-[var(--kg-text)]">
                    {t.subject}
                    <Badge>{ticketStatusLabel(t.status)}</Badge>
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap break-words rounded-2xl rounded-tl-md border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-4 py-3 text-base leading-relaxed text-[var(--kg-text)]">
                    {t.message}
                  </p>
                  <p className="mt-1.5 text-sm tabular-nums text-[var(--kg-muted)]">{formatDateTime(t.created_at)}</p>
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
