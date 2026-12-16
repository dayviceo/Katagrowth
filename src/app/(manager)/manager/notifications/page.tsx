// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { dateKeyInAppTimeZone, formatDateTime } from "@/lib/format";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import {
  createNotification,
  listMyNotifications,
  markAllNotificationsRead,
} from "@/modules/notifications/service";
import { PushSubscribe } from "@/modules/notifications/components/PushSubscribe";
import { describeSchedule, shiftState } from "@/modules/team/schedule";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";

/**
 * Central de avisos dentro do app: convite aceito, pedido atribuído,
 * escala. Mostra também a escala do funcionário e o estado do turno
 * de hoje; o aviso de escala do dia e gerado uma vez por dia (dedupe).
 */
export default async function NotificationsPage() {
  const manager = await requireManager();
  const client = createSessionClient();
  const shift = shiftState(manager.teamMember.schedule);

  if (shift.entry && (shift.state === "starting_soon" || shift.state === "in_shift")) {
    const today = dateKeyInAppTimeZone(new Date());
    try {
      await createNotification(createServiceRoleClient(), {
        tenantId: manager.tenantId,
        memberId: manager.member.id,
        userId: manager.user.id,
        type: "shift_today",
        title: shift.state === "in_shift" ? "Seu turno começou" : "Seu turno está próximo",
        body: `Hoje: ${shift.entry.start}-${shift.entry.end}. Fique disponível na sua tela de trabalho.`,
        link: "/manager/notifications",
        dedupeKey: `shift:${manager.member.id}:${today}`,
        // Gerado ao abrir a tela: nao apita push no proprio aparelho.
        push: false,
      });
    } catch {
      /* sem 0021/servico: banner abaixo continua mostrando */
    }
  }

  const notifications = await listMyNotifications(client).catch(() => []);
  const unread = notifications.filter((n) => !n.read_at).length;

  async function markRead() {
    "use server";
    await markAllNotificationsRead(createSessionClient());
  }

  return (
    <div className={`${pageIdentityClass("inbox")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="inbox"
        title="Avisos"
        subtitle="Convites aceitos, pedidos atribuídos e sua escala — dentro do aplicativo."
      >
        {unread > 0 ? (
          <span className="kg-chip max-w-full border-red-700 bg-red-700 font-bold text-white">{unread} não lido(s)</span>
        ) : (
          <span className="kg-chip max-w-full border-ink-200 bg-white text-ink-800">Tudo lido</span>
        )}
      </IdentityHeader>

      <Card>
        <h2 className="kg-section-title">Minha escala</h2>
        <p className="mt-1 text-base font-medium text-ink-800">{describeSchedule(manager.teamMember.schedule)}</p>
        {shift.entry && shift.state === "in_shift" && (
          <p className="mt-2 rounded-2xl border border-brand-300 bg-brand-50 px-3.5 py-2.5 text-base font-semibold text-brand-900">
            Seu turno de hoje ({shift.entry.start}-{shift.entry.end}) já começou. Fique disponível na
            sua tela de trabalho.
          </p>
        )}
        {shift.entry && shift.state === "starting_soon" && (
          <p className="mt-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-base font-semibold text-amber-950">
            Seu turno começa em {shift.minutesToStart} min ({shift.entry.start}-{shift.entry.end}).
          </p>
        )}
        {shift.entry && shift.state === "upcoming" && (
          <p className="mt-2 text-base font-medium text-ink-800">
            Hoje seu turno é {shift.entry.start}-{shift.entry.end}.
          </p>
        )}
        <div className="mt-4 border-t border-ink-100 pt-4">
          <PushSubscribe memberId={manager.member.id} tenantId={manager.tenantId} />
        </div>
      </Card>

      <section aria-label="Meus avisos" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="kg-section-title">
            Meus avisos{unread > 0 ? ` (${unread} não lidos)` : ""}
          </h2>
          {unread > 0 && (
            <form action={markRead}>
              <Button type="submit" variant="secondary">
                Marcar todos como lidos
              </Button>
            </form>
          )}
        </div>
        {notifications.length === 0 ? (
          <EmptyState>
            Nenhum aviso ainda. Quando um convite for aceito, um pedido for atribuído a você ou sua
            escala mudar, aparece aqui.
          </EmptyState>
        ) : (
          notifications.map((n) => (
            <Card
              key={n.id}
              className={n.read_at ? "" : "border-l-4 border-l-red-700"}
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className={`mt-2 h-3 w-3 shrink-0 rounded-full ${n.read_at ? "bg-ink-300" : "bg-red-700"}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 break-words text-base font-bold text-ink-950">
                    {n.title}
                    {!n.read_at && <Badge tone="red">Novo</Badge>}
                  </p>
                  {n.body && <p className="mt-1 break-words text-base leading-relaxed text-ink-800">{n.body}</p>}
                  <p className="mt-1.5 text-sm tabular-nums text-ink-600">{formatDateTime(n.created_at)}</p>
                  {n.link && (
                    <Link
                      href={n.link}
                      className="mt-2.5 inline-flex min-h-11 items-center rounded-full bg-brand-600 px-4 py-2 text-base font-bold text-white shadow-soft transition-colors hover:bg-brand-700"
                    >
                      Abrir
                    </Link>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}
