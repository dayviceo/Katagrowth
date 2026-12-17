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
 *
 * Redesenho nos tokens --kg-* (claro/escuro AA): chip de não lidos
 * sem fundo fixo escuro, escala em card com selo do estado do turno
 * e urgência honesta na lista — urgente (vermelho) só para pedido
 * atribuído não lido e ainda dentro do prazo; atribuição vencida é
 * rebaixada com selo "Expirado", sem chamar para agir.
 */

/** Rótulo curto do tipo de aviso (tipos gravados pelo service). */
const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  order_assigned: "Pedido atribuído",
  order_issue: "Problema relatado pelo cliente",
  invite_accepted: "Convite aceito",
  shift_today: "Escala de hoje",
};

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
        // Gerado ao abrir a tela: não apita push no próprio aparelho.
        push: false,
      });
    } catch {
      /* sem 0021/serviço: banner abaixo continua mostrando */
    }
  }

  let loadError = false;
  const notifications = await listMyNotifications(client).catch(() => {
    loadError = true;
    return [];
  });
  const unread = notifications.filter((n) => !n.read_at).length;

  async function markRead() {
    "use server";
    await markAllNotificationsRead(createSessionClient());
  }

  const now = Date.now();
  const unreadLabel = unread === 1 ? "1 não lido" : `${unread} não lidos`;
  // Urgente de verdade: atribuição não lida ainda dentro do prazo.
  const urgentCount = notifications.filter(
    (n) =>
      !n.read_at &&
      ((n.type === "order_assigned" && !isExpiredAssignment(n, now)) || n.type === "order_issue"),
  ).length;

  const shiftBadge =
    shift.state === "in_shift"
      ? { tone: "brand" as const, label: "Turno em andamento" }
      : shift.state === "starting_soon"
        ? { tone: "amber" as const, label: "Turno próximo" }
        : shift.state === "upcoming"
          ? { tone: "neutral" as const, label: "Turno hoje" }
          : shift.state === "finished"
            ? { tone: "neutral" as const, label: "Turno de hoje encerrado" }
            : { tone: "neutral" as const, label: "Sem turno hoje" };

  return (
    <div className={`${pageIdentityClass("inbox")} flex min-w-0 flex-col gap-4`}>
      <IdentityHeader
        identity="inbox"
        title="Avisos"
        subtitle="Convites, pedidos atribuídos e sua escala."
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {unread > 0 ? (
            <span className="kg-chip max-w-full break-words border-[var(--kg-primary)] bg-[var(--kg-primary-soft)] font-bold text-[var(--kg-on-primary-soft)]">{unreadLabel}</span>
          ) : (
            <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-muted)]">Tudo lido</span>
          )}
          {urgentCount > 0 && (
            <span className="kg-chip max-w-full break-words border-[var(--kg-status-late-dot)] bg-[var(--kg-status-late-bg)] font-bold text-[var(--kg-status-late-fg)]">
              {urgentCount === 1
                ? "1 pedido pedindo ação agora"
                : `${urgentCount} pedidos pedindo ação agora`}
            </span>
          )}
        </div>
      </IdentityHeader>

      <Card className="kg-rise kg-rise-1">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h2 className="kg-section-title">Minha escala</h2>
          <Badge tone={shiftBadge.tone}>{shiftBadge.label}</Badge>
        </div>
        <p className="mt-1 break-words text-base font-medium text-[var(--kg-text)]">{describeSchedule(manager.teamMember.schedule)}</p>
        {shift.entry && shift.state === "in_shift" && (
          <p className="mt-2 break-words rounded-2xl border border-[var(--kg-status-ready-dot)] bg-[var(--kg-status-ready-bg)] px-3.5 py-2.5 text-base font-semibold text-[var(--kg-status-ready-fg)]">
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
        {shift.entry && shift.state === "finished" && (
          <p className="mt-2 break-words text-base font-medium text-[var(--kg-muted)]">
            Seu turno de hoje ({shift.entry.start}-{shift.entry.end}) já terminou.
          </p>
        )}
        <div className="mt-4 min-w-0 border-t border-[var(--kg-border)] pt-4">
          <PushSubscribe memberId={manager.member.id} tenantId={manager.tenantId} />
        </div>
      </Card>

      <section aria-label="Meus avisos" className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <h2 className="kg-section-title">
            Meus avisos
            {unread > 0 && (
              <span className="ml-2 align-middle text-sm font-bold text-[var(--kg-muted)]">
                {unreadLabel}
              </span>
            )}
          </h2>
          {unread > 0 && (
            <form action={markRead}>
              <Button type="submit" variant="secondary" className="min-h-11 px-4 text-sm">
                Marcar todos como lidos
              </Button>
            </form>
          )}
        </div>
        {loadError ? (
          <p className="kg-alert-error" role="alert">
            Não foi possível carregar seus avisos agora. Isso não quer dizer que não há avisos —
            recarregue a página em alguns instantes.
          </p>
        ) : notifications.length === 0 ? (
          <EmptyState>
            Nenhum aviso ainda. Quando um convite for aceito, um pedido for atribuído a você ou sua
            escala mudar, aparece aqui.
          </EmptyState>
        ) : (
          notifications.map((n) => {
            // Atribuição vencida não é ação atual: rebaixada, sem
            // vermelho urgente e sem botão chamando para agir.
            const expired = isExpiredAssignment(n, now);
            const urgent =
              !n.read_at && !expired && (n.type === "order_assigned" || n.type === "order_issue");
            const typeLabel = NOTIFICATION_TYPE_LABELS[n.type];
            return (
              <Card
                key={n.id}
                className={urgent ? "border-l-4 border-l-[var(--kg-danger)]" : !n.read_at && !expired ? "border-l-4 border-l-[var(--kg-primary)]" : ""}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-2 h-3 w-3 shrink-0 rounded-full ${
                      urgent ? "bg-[var(--kg-danger)]" : !n.read_at && !expired ? "bg-[var(--kg-primary)]" : "bg-[var(--kg-border-strong)]"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    {typeLabel && (
                      <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--kg-muted)]">
                        {typeLabel}
                      </p>
                    )}
                    <p
                      className={`mt-0.5 flex flex-wrap items-center gap-2 break-words text-base font-bold ${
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
                          className="kg-btn-primary mt-2.5 inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold shadow-soft transition-colors"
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
