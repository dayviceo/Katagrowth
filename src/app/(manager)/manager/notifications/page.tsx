// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { dateKeyInAppTimeZone, formatDateTime } from "@/lib/format";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import {
  createNotification,
  displayNotificationText,
  isExpiredAssignment,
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

  const now = Date.now();
  const unreadLabel = unread === 1 ? "1 não lido" : `${unread} não lidos`;

  return (
    <div className={`${pageIdentityClass("inbox")} flex min-w-0 flex-col gap-4`}>
      <IdentityHeader
        identity="inbox"
        title="Avisos"
        subtitle="Convites, pedidos atribuídos e sua escala."
      >
        {unread > 0 ? (
          <span className="kg-chip max-w-full break-words border-ink-900 bg-ink-900 font-bold text-white">{unreadLabel}</span>
        ) : (
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">Tudo lido</span>
        )}
      </IdentityHeader>

      <Card>
        <h2 className="kg-section-title">Minha escala</h2>
        <p className="mt-1 break-words text-base font-medium text-[var(--kg-text)]">{describeSchedule(manager.teamMember.schedule)}</p>
        {shift.entry && shift.state === "in_shift" && (
          <p className="mt-2 break-words rounded-2xl border border-brand-300 bg-[var(--kg-primary-soft)] px-3.5 py-2.5 text-base font-semibold text-[var(--kg-on-primary-soft)]">
            Seu turno de hoje ({shift.entry.start}-{shift.entry.end}) já começou. Fique disponível na
            sua tela de trabalho.
          </p>
        )}
        {shift.entry && shift.state === "starting_soon" && (
          <p className="mt-2 break-words rounded-2xl border border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] px-3.5 py-2.5 text-base font-semibold text-[var(--kg-status-new-fg)]">
            Seu turno começa em {shift.minutesToStart} min ({shift.entry.start}-{shift.entry.end}).
          </p>
        )}
        {shift.entry && shift.state === "upcoming" && (
          <p className="mt-2 break-words text-base font-medium text-[var(--kg-text)]">
            Hoje seu turno é {shift.entry.start}-{shift.entry.end}.
          </p>
        )}
        <div className="mt-4 min-w-0 border-t border-[var(--kg-border)] pt-4">
          <PushSubscribe memberId={manager.member.id} tenantId={manager.tenantId} />
        </div>
      </Card>

      <section aria-label="Meus avisos" className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <h2 className="kg-section-title">Meus avisos</h2>
          {unread > 0 && (
            <form action={markRead}>
              <Button type="submit" variant="secondary" className="min-h-11 px-4 text-sm">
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
          notifications.map((n) => {
            // Atribuição vencida não é ação atual: rebaixada, sem
            // vermelho urgente e sem botão chamando para agir.
            const expired = isExpiredAssignment(n, now);
            const urgent = !n.read_at && !expired && n.type === "order_assigned";
            return (
              <Card
                key={n.id}
                className={urgent ? "border-l-4 border-l-red-700" : !n.read_at && !expired ? "border-l-4 border-l-brand-600" : ""}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-2 h-3 w-3 shrink-0 rounded-full ${
                      urgent ? "bg-red-700" : !n.read_at && !expired ? "bg-brand-600" : "bg-[var(--kg-border-strong)]"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`flex flex-wrap items-center gap-2 break-words text-base font-bold ${
                        expired ? "text-[var(--kg-muted)]" : "text-[var(--kg-text)]"
                      }`}
                    >
                      {displayNotificationText(n.title)}
                      {expired ? (
                        <Badge tone="neutral">Expirado</Badge>
                      ) : (
                        !n.read_at && <Badge tone={urgent ? "red" : "brand"}>Novo</Badge>
                      )}
                    </p>
                    {n.body && (
                      <p className={`mt-1 break-words text-base leading-relaxed ${expired ? "text-[var(--kg-muted)]" : "text-[var(--kg-text)]"}`}>
                        {displayNotificationText(n.body)}
                      </p>
                    )}
                    {expired && (
                      <p className="mt-1 break-words text-sm font-semibold text-[var(--kg-muted)]">
                        O prazo de aceite já passou.
                      </p>
                    )}
                    <p className="mt-1.5 text-sm tabular-nums text-[var(--kg-muted)]">{formatDateTime(n.created_at)}</p>
                    {n.link &&
                      (expired ? (
                        <Link
                          href={n.link}
                          className="mt-1 inline-flex min-h-11 items-center break-words text-base font-semibold text-[var(--kg-muted)] underline underline-offset-2"
                        >
                          Ver minha tela de trabalho
                        </Link>
                      ) : (
                        <Link
                          href={n.link}
                          className="mt-2.5 inline-flex min-h-11 items-center rounded-full bg-brand-600 px-4 py-2 text-base font-bold text-white shadow-soft transition-colors hover:bg-brand-700"
                        >
                          Abrir
                        </Link>
                      ))}
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </section>
    </div>
  );
}
