// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { formatBRL, formatDate } from "@/lib/format";
import { Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  filterCustomers,
  renderWhatsappMessage,
  summarizeCustomers,
  whatsappLink,
  SEGMENT_LABELS,
  type Coupon,
} from "@/modules/crm/calc";
import { getCrmSettings, listCoupons, listCrmOrders } from "@/modules/crm/service";
import {
  deleteCouponAction,
  saveCouponAction,
  saveCrmSettingsAction,
} from "@/app/(manager)/manager/customers/actions";

const ERROR_MESSAGES: Record<string, string> = {
  "coupon-invalid": "Confira o cupom: código, desconto, validade e limites precisam ser válidos.",
  "coupon-duplicate": "Já existe um cupom com esse código neste restaurante.",
  "coupon-save": "Não foi possível salvar o cupom. Tente de novo.",
  "crm-invalid": "Confira o limiar de dias (1 a 365) e o modelo de mensagem.",
  "crm-save": "Não foi possível salvar as configurações do CRM. Tente de novo.",
};
const SAVED_MESSAGES: Record<string, string> = {
  coupon: "Cupom salvo. Ele já vale no checkout do cardápio.",
  "coupon-deleted": "Cupom excluído. Pedidos antigos mantêm o desconto registrado.",
  crm: "Configurações de clientes salvas.",
};

const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
/** ISO -> valor de input datetime-local em America/Sao_Paulo. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso));
  return parts.replace(" ", "T");
}

function CouponFields({ coupon, canWrite }: { coupon?: Coupon; canWrite: boolean }) {
  const label = "flex flex-col gap-1 text-sm font-semibold text-[var(--kg-text)]";
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={label}>
        Código
        <Input name="code" required maxLength={40} defaultValue={coupon?.code ?? ""} disabled={!canWrite}
          placeholder="Ex.: BEMVINDO10" className="uppercase" autoComplete="off" />
      </label>
      <label className={label}>
        Descrição (opcional)
        <Input name="description" maxLength={160} defaultValue={coupon?.description ?? ""} disabled={!canWrite}
          placeholder="Ex.: 10% na primeira compra" />
      </label>
      <label className={label}>
        Tipo de desconto
        <select name="kind" defaultValue={coupon?.kind ?? "percent"} disabled={!canWrite} className="kg-input">
          <option value="percent">Percentual (%)</option>
          <option value="fixed">Valor fixo (R$)</option>
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          % de desconto
          <Input name="percent_off" type="number" min={1} max={100} inputMode="numeric"
            defaultValue={coupon?.percent_off ?? ""} disabled={!canWrite} placeholder="10" />
        </label>
        <label className={label}>
          Valor (R$)
          <Input name="amount" inputMode="decimal"
            defaultValue={coupon?.amount_cents ? centsToInput(coupon.amount_cents) : ""} disabled={!canWrite}
            placeholder="5,00" />
        </label>
      </div>
      <label className={label}>
        Pedido mínimo (R$, sobre o subtotal)
        <Input name="min_subtotal" inputMode="decimal"
          defaultValue={coupon ? centsToInput(coupon.min_subtotal_cents) : "0,00"} disabled={!canWrite} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          Limite total de usos
          <Input name="max_uses" type="number" min={1} inputMode="numeric"
            defaultValue={coupon?.max_uses ?? ""} disabled={!canWrite} placeholder="Sem limite" />
        </label>
        <label className={label}>
          Usos por cliente
          <Input name="max_uses_per_customer" type="number" min={1} inputMode="numeric"
            defaultValue={coupon?.max_uses_per_customer ?? ""} disabled={!canWrite} placeholder="Sem limite" />
        </label>
      </div>
      <label className={label}>
        Começa em (opcional)
        <Input name="starts_at" type="datetime-local" defaultValue={toLocalInput(coupon?.starts_at ?? null)} disabled={!canWrite} />
      </label>
      <label className={label}>
        Termina em (opcional)
        <Input name="ends_at" type="datetime-local" defaultValue={toLocalInput(coupon?.ends_at ?? null)} disabled={!canWrite} />
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--kg-text)]">
        <input type="checkbox" name="is_active" defaultChecked={coupon?.is_active ?? true} disabled={!canWrite}
          className="h-5 w-5 accent-[var(--kg-primary)]" />
        Cupom ativo
      </label>
    </div>
  );
}

/**
 * CRM leve + cupons (0027): clientes agregados de pedidos reais
 * (cancelado não conta; total/ticket só de concluídos), segmento
 * novo/recorrente/sumido com limiar editável, WhatsApp assistido
 * (quem envia é o dono) e cupons editáveis validados no servidor.
 */
export default async function CustomersPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string; q?: string; segment?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);

  const warnings: string[] = [];
  const [couponsRes, ordersRes, settingsRes] = await Promise.allSettled([
    listCoupons(client, manager.tenantId),
    listCrmOrders(client, manager.tenantId),
    getCrmSettings(client, manager.tenantId),
  ]);
  const coupons = couponsRes.status === "fulfilled" ? couponsRes.value : [];
  if (couponsRes.status !== "fulfilled") warnings.push("Não foi possível carregar os cupons agora.");
  const orders = ordersRes.status === "fulfilled" ? ordersRes.value : [];
  if (ordersRes.status !== "fulfilled") warnings.push("Não foi possível carregar os clientes agora.");
  const settings =
    settingsRes.status === "fulfilled"
      ? settingsRes.value
      : { goneDays: 30, whatsappTemplate: "Olá, {nome}! Sentimos sua falta por aqui. Que tal pedir de novo hoje?" };

  const customers = summarizeCustomers(orders, settings.goneDays);
  const visible = filterCustomers(customers, searchParams.q ?? "", searchParams.segment ?? "todos");
  const counts = {
    novo: customers.filter((c) => c.segment === "novo").length,
    recorrente: customers.filter((c) => c.segment === "recorrente").length,
    sumido: customers.filter((c) => c.segment === "sumido").length,
  };

  return (
    <div className={`${pageIdentityClass("people")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="people"
        title="Clientes e cupons"
        subtitle="Quem já pediu de verdade, quem sumiu e cupons validados no servidor."
      >
        <span className="kg-chip max-w-full break-words border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
          {manager.tenant.name}
        </span>
      </IdentityHeader>

      {searchParams.saved && SAVED_MESSAGES[searchParams.saved] && (
        <p className="kg-alert-ok" role="status">{SAVED_MESSAGES[searchParams.saved]}</p>
      )}
      {searchParams.error && (
        <p className="kg-alert-error" role="alert">
          {ERROR_MESSAGES[searchParams.error] ?? "Não foi possível salvar. Tente de novo."}
        </p>
      )}
      {warnings.map((w) => (
        <p key={w} className="kg-alert-warn" role="alert">{w}</p>
      ))}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">
          Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura. Apenas o dono ou o gerente
          editam cupons e configurações.
        </p>
      )}

      <Card className="kg-rise kg-rise-1">
        <h2 className="text-lg font-extrabold text-[var(--kg-text)]">Clientes</h2>
        <p className="mt-1 text-sm text-[var(--kg-muted)]">
          A partir de pedidos reais (cancelados não contam). Sumido = último pedido há mais de{" "}
          {settings.goneDays} dias. Telefone só aparece aqui, para a equipe do restaurante.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-sm font-bold text-[var(--kg-text)]">
          <span className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface-2)]">{customers.length} clientes</span>
          <span className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface-2)]">{counts.recorrente} recorrentes</span>
          <span className="kg-chip border-[var(--kg-border)] bg-[var(--kg-status-late-bg)] text-[var(--kg-status-late-fg)]">{counts.sumido} sumidos</span>
          <span className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface-2)]">{counts.novo} novos</span>
        </div>

        <form method="get" className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="crm-q">Buscar cliente por nome ou telefone</label>
          <Input id="crm-q" name="q" defaultValue={searchParams.q ?? ""} placeholder="Buscar por nome ou telefone"
            className="min-w-0 flex-1" />
          <label className="sr-only" htmlFor="crm-segment">Segmento</label>
          <select id="crm-segment" name="segment" defaultValue={searchParams.segment ?? "todos"} className="kg-input sm:w-48">
            <option value="todos">Todos</option>
            <option value="sumido">Sumidos</option>
            <option value="recorrente">Recorrentes</option>
            <option value="novo">Novos</option>
          </select>
          <Button type="submit" variant="secondary">Buscar</Button>
        </form>

        {customers.length === 0 ? (
          <EmptyState>
            Nenhum cliente ainda. Quando pedidos com nome ou telefone entrarem, eles aparecem aqui
            automaticamente — sem cadastro manual.
          </EmptyState>
        ) : visible.length === 0 ? (
          <EmptyState>Nenhum cliente bate com essa busca/filtro.</EmptyState>
        ) : (
          <ul className="mt-4 flex flex-col divide-y divide-[var(--kg-border)]">
            {visible.map((c) => {
              const link = whatsappLink(c.phone, renderWhatsappMessage(settings.whatsappTemplate, c.name));
              return (
                <li key={c.key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-bold text-[var(--kg-text)]">
                      <span className="break-words">{c.name}</span>
                      <span className={`kg-chip ${c.segment === "sumido" ? "bg-[var(--kg-status-late-bg)] text-[var(--kg-status-late-fg)]" : "bg-[var(--kg-surface-2)] text-[var(--kg-text)]"}`}>
                        {SEGMENT_LABELS[c.segment]}
                      </span>
                    </p>
                    <p className="text-sm text-[var(--kg-muted)]">
                      {c.phone ?? "sem telefone"} · {c.orders} pedido{c.orders === 1 ? "" : "s"} ·{" "}
                      total {formatBRL(c.totalCents)} · ticket {formatBRL(c.ticketCents)} · último{" "}
                      {formatDate(c.lastOrderAt)} ({c.daysSinceLast === 0 ? "hoje" : `há ${c.daysSinceLast} dia${c.daysSinceLast === 1 ? "" : "s"}`})
                    </p>
                  </div>
                  {link ? (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary)] px-4 py-2 text-sm font-bold text-[var(--kg-on-primary)] transition-transform active:scale-[0.98]"
                    >
                      Chamar no WhatsApp
                    </a>
                  ) : (
                    <span className="shrink-0 text-sm text-[var(--kg-muted)]">Sem WhatsApp válido</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-sm text-[var(--kg-muted)]">
          O botão abre o seu WhatsApp com a mensagem pronta — quem envia é você. Nada é disparado
          automaticamente pelo sistema.
        </p>
      </Card>

      <Card className="kg-rise kg-rise-2">
        <h2 className="text-lg font-extrabold text-[var(--kg-text)]">Configurações de clientes</h2>
        <form action={saveCrmSettingsAction} className="mt-3 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold text-[var(--kg-text)] sm:max-w-xs">
            Considerar sumido após (dias sem pedir)
            <Input name="gone_days" type="number" min={1} max={365} inputMode="numeric"
              defaultValue={settings.goneDays} disabled={!canWrite} required />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-[var(--kg-text)]">
            Modelo da mensagem de WhatsApp (use {"{nome}"} para o primeiro nome)
            <textarea
              name="whatsapp_template"
              defaultValue={settings.whatsappTemplate}
              disabled={!canWrite}
              required
              maxLength={1000}
              rows={3}
              className="kg-input min-w-0"
            />
          </label>
          {canWrite && <Button type="submit" className="w-full sm:w-auto sm:self-start">Salvar configurações</Button>}
        </form>
      </Card>

      <Card className="kg-rise kg-rise-3">
        <h2 className="text-lg font-extrabold text-[var(--kg-text)]">Cupons</h2>
        <p className="mt-1 text-sm text-[var(--kg-muted)]">
          Desconto sobre o subtotal (a taxa de entrega não entra), calculado e limitado no servidor.
          O cliente digita o código no checkout; limite total e por cliente nunca passam, mesmo com
          dois pedidos ao mesmo tempo. Pedido cancelado devolve o uso.
        </p>

        {coupons.length === 0 ? (
          <EmptyState>Nenhum cupom criado ainda. Crie o primeiro abaixo.</EmptyState>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            {coupons.map((coupon) => (
              <details key={coupon.id} className="rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4">
                <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 py-2 font-bold text-[var(--kg-text)]">
                  <span className="uppercase">{coupon.code}</span>
                  <span className="text-sm font-semibold text-[var(--kg-muted)]">
                    {coupon.kind === "percent" ? `${coupon.percent_off}%` : formatBRL(coupon.amount_cents ?? 0)}
                    {coupon.min_subtotal_cents > 0 ? ` · mínimo ${formatBRL(coupon.min_subtotal_cents)}` : ""}
                    {" · "}{coupon.uses} uso{coupon.uses === 1 ? "" : "s"}
                    {coupon.max_uses ? ` de ${coupon.max_uses}` : ""}
                    {coupon.is_active ? "" : " · inativo"}
                  </span>
                </summary>
                <form action={saveCouponAction} className="flex flex-col gap-3 pb-4">
                  <input type="hidden" name="coupon_id" value={coupon.id} />
                  <CouponFields coupon={coupon} canWrite={canWrite} />
                  {canWrite && (
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit">Salvar cupom</Button>
                    </div>
                  )}
                </form>
                {canWrite && (
                  <form action={deleteCouponAction} className="pb-4">
                    <input type="hidden" name="coupon_id" value={coupon.id} />
                    <Button type="submit" variant="danger">Excluir cupom</Button>
                  </form>
                )}
              </details>
            ))}
          </div>
        )}

        {canWrite && (
          <form action={saveCouponAction} className="mt-5 flex flex-col gap-3 border-t border-[var(--kg-border)] pt-4">
            <h3 className="font-extrabold text-[var(--kg-text)]">Novo cupom</h3>
            <CouponFields canWrite={canWrite} />
            <Button type="submit" className="w-full sm:w-auto sm:self-start">Criar cupom</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
