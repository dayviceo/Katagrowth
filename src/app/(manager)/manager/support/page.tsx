// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { listOwnTickets } from "@/modules/support/service";
import { formatDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createTicketAction } from "@/app/(manager)/manager/support/actions";

/**
 * FOOD MANAGER - Suporte (Fase 4).
 * Abrir chamado e listar os chamados do restaurante. A resposta do
 * operador chega pelo Master (Fase 3 ja lista os chamados); nao ha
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="kg-title">Suporte</h1>
        <p className="mt-1 text-sm text-ink-600">Abra um chamado para o operador da plataforma.</p>
      </div>

      {searchParams.error && (
        <Card className="border-red-200 bg-red-50">
          <p className="text-sm text-red-900">Nao foi possivel abrir o chamado. Confira os campos e tente de novo.</p>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">Novo chamado</h2>
        <form action={createTicketAction} className="mt-3 flex flex-col gap-3">
          <label className="kg-label">
            Assunto
            <Input name="subject" required minLength={3} maxLength={160} placeholder="Ex.: Nao consigo subir foto do produto" />
          </label>
          <label className="kg-label">
            Mensagem
            <textarea
              name="message"
              required
              minLength={3}
              maxLength={2000}
              rows={4}
              placeholder="Descreva o problema com o maximo de detalhes."
              className="w-full kg-input"
            />
          </label>
          <Button type="submit" className="self-start">
            Abrir chamado
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="font-semibold">Meus chamados ({tickets.length})</h2>
        {tickets.length === 0 ? (
          <p className="mt-2 text-sm text-ink-600">Nenhum chamado aberto ainda.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-3">
            {tickets.map((t) => (
              <li key={t.id} className="border-b border-ink-50 pb-3 last:border-0 last:pb-0">
                <p className="text-sm font-medium">
                  {t.subject} <span className="ml-1 rounded bg-ink-50 px-2 py-0.5 text-xs font-normal text-ink-600">{t.status}</span>
                </p>
                <p className="mt-1 text-sm text-ink-600">{t.message}</p>
                <p className="mt-1 text-xs text-ink-500">{formatDateTime(t.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
