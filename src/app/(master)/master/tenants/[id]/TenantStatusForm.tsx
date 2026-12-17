"use client";

/**
 * Mudança de status do cliente no Master, com confirmação antes da
 * ação destrutiva (auditoria comercial 2026-12-16, P1-11).
 *
 * Suspender/cancelar não dispara direto: o primeiro envio só abre a
 * confirmação inline explicando a consequência real (a equipe perde
 * o acesso ao painel na hora e cai na tela de acesso suspenso; nada
 * é apagado; dá para reverter aqui mesmo mudando o status de volta).
 * Só o botão "Confirmar…" envia — para a MESMA server action de
 * antes, sem mudar regra de negócio. Status não destrutivo (ativo/
 * trial) continua em um toque. Foco inicial da confirmação fica no
 * "Voltar", nunca no botão destrutivo; Escape também volta.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { updateTenantStatusAction } from "@/app/(master)/master/tenants/actions";
import { TENANT_STATUS_LABELS, type TenantStatus } from "@/modules/tenancy/types";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

const STATUSES: TenantStatus[] = ["trial", "active", "suspended", "cancelled"];
const DESTRUCTIVE: TenantStatus[] = ["suspended", "cancelled"];

export function TenantStatusForm({
  tenantId,
  tenantName,
  currentStatus,
}: {
  tenantId: string;
  tenantName: string;
  currentStatus: TenantStatus;
}) {
  const [status, setStatus] = useState<TenantStatus>(currentStatus);
  const [confirming, setConfirming] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);

  const needsConfirmation = DESTRUCTIVE.includes(status) && status !== currentStatus;

  useEffect(() => {
    if (confirming) backRef.current?.focus();
  }, [confirming]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (needsConfirmation && !confirming) {
      event.preventDefault();
      setConfirming(true);
    }
  }

  const verb = status === "cancelled" ? "Cancelar" : "Suspender";

  return (
    <form
      action={updateTenantStatusAction}
      onSubmit={onSubmit}
      onKeyDown={(event) => {
        if (event.key === "Escape" && confirming) setConfirming(false);
      }}
      className="mt-3"
    >
      <input type="hidden" name="id" value={tenantId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="kg-label min-w-0 flex-1 basis-56 sm:flex-none">
          Nova situação
          <Select
            name="status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as TenantStatus);
              setConfirming(false);
            }}
            className="w-full sm:w-64"
          >
            {STATUSES.map((option) => (
              <option key={option} value={option}>
                {TENANT_STATUS_LABELS[option]}
              </option>
            ))}
          </Select>
        </label>
        {!confirming && (
          <Button type="submit" variant="secondary">
            Atualizar situação
          </Button>
        )}
      </div>

      {confirming && needsConfirmation && (
        <div
          role="alertdialog"
          aria-label={`${verb} ${tenantName}?`}
          aria-describedby="tenant-status-consequence"
          className="kg-pop mt-3 rounded-[var(--kg-radius-lg)] border border-[var(--kg-status-late-dot)] bg-[var(--kg-status-late-bg)] p-4"
        >
          <p className="break-words text-base font-bold leading-relaxed text-[var(--kg-status-late-fg)]">
            {verb} o acesso de {tenantName}?
          </p>
          <p
            id="tenant-status-consequence"
            className="mt-1.5 text-base leading-relaxed text-[var(--kg-status-late-fg)]"
          >
            A equipe do restaurante perde o acesso ao painel imediatamente e passa a ver a tela
            de acesso suspenso — não consegue alterar cardápio nem configurações enquanto estiver{" "}
            {status === "cancelled" ? "cancelado" : "suspenso"}. Nenhum dado é apagado, e você
            pode reverter aqui mesmo voltando a situação para Ativo.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              ref={backRef}
              type="button"
              className="kg-btn-secondary inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2.5 text-center text-sm font-bold leading-snug transition-colors active:scale-[0.98]"
              onClick={() => setConfirming(false)}
            >
              Voltar, não {verb.toLowerCase()}
            </button>
            <Button type="submit" variant="danger" className="min-h-11">
              Confirmar: {verb.toLowerCase()} {tenantName}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
