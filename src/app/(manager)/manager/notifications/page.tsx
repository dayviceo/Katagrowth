// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { formatDateTime } from "@/lib/format";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import {
  createNotification,
  listMyNotifications,
  markAllNotificationsRead,
} from "@/modules/notifications/service";
import { PushSubscribe } from "@/modules/notifications/components/PushSubscribe";
import { describeSchedule, shiftState } from "@/modules/team/schedule";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/**
 * Central de avisos dentro do app: convite aceito, pedido atribuido,
 * escala. Mostra tambem a escala do funcionario e o estado do turno
 * de hoje; o aviso de escala do dia e gerado uma vez por dia (dedupe).
 */
export default async function NotificationsPage() {
  const manager = await requireManager();
  const client = createSessionClient();
  const shift = shiftState(manager.teamMember.schedule);

  if (shift.entry && (shift.state === "starting_soon" || shift.state === "in_shift")) {
    const today = new Date().toISOString().slice(0, 10);
    try {
      await createNotification(createServiceRoleClient(), {
        tenantId: manager.tenantId,
        memberId: manager.member.id,
        userId: manager.user.id,
        type: "shift_today",
        title: shift.state === "in_shift" ? "Seu turno comecou" : "Seu turno esta proximo",
        body: `Hoje: ${shift.entry.start}-${shift.entry.end}. Fique disponivel na sua tela de trabalho.`,
        link: "/manager/notifications",
        dedupeKey: `shift:${manager.member.id}:${today}`,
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Avisos</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Convites aceitos, pedidos atribuidos e sua escala — dentro do aplicativo.
        </p>
      </div>

      <Card>
        <h2 className="font-semibold">Minha escala</h2>
        <p className="mt-1 text-sm text-neutral-700">{describeSchedule(manager.teamMember.schedule)}</p>
        {shift.entry && shift.state === "in_shift" && (
          <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-sm font-semibold text-green-900">
            Seu turno de hoje ({shift.entry.start}-{shift.entry.end}) ja comecou. Fique disponivel na
            sua tela de trabalho.
          </p>
        )}
        {shift.entry && shift.state === "starting_soon" && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
            Seu turno comeca em {shift.minutesToStart} min ({shift.entry.start}-{shift.entry.end}).
          </p>
        )}
        {shift.entry && shift.state === "upcoming" && (
          <p className="mt-2 text-sm text-neutral-600">
            Hoje seu turno e {shift.entry.start}-{shift.entry.end}.
          </p>
        )}
        <div className="mt-4 border-t border-neutral-100 pt-4">
          <PushSubscribe memberId={manager.member.id} tenantId={manager.tenantId} />
        </div>
      </Card>

      <section aria-label="Meus avisos" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">
            Meus avisos{unread > 0 ? ` (${unread} nao lidos)` : ""}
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
          <Card>
            <p className="text-sm text-neutral-600">
              Nenhum aviso ainda. Quando um convite for aceito, um pedido for atribuido a voce ou sua
              escala mudar, aparece aqui.
            </p>
          </Card>
        ) : (
          notifications.map((n) => (
            <Card key={n.id} className={n.read_at ? "opacity-70" : "border-green-400"}>
              <p className="font-semibold">{n.title}</p>
              {n.body && <p className="mt-1 text-sm text-neutral-700">{n.body}</p>}
              <p className="mt-1 text-xs text-neutral-500">{formatDateTime(n.created_at)}</p>
              {n.link && (
                <Link href={n.link} className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">
                  Abrir
                </Link>
              )}
            </Card>
          ))
        )}
      </section>
    </div>
  );
}
