"use client";

/**
 * Formulário de lead da home (Etapa 3, Frente B).
 * Grava na tabela `leads` do Master via server action; sucesso e
 * erro são os que o servidor devolve (nada é fingido no cliente).
 * Acessível: label ligado a cada campo, aria-invalid/aria-describedby
 * nos erros, foco vai para o primeiro campo inválido ou para a
 * mensagem de sucesso. Alvos >= 44px, tokens --kg-* (claro/escuro).
 */
import { useEffect, useRef, useState } from "react";
import { useFormState } from "react-dom";
import { submitHomeLeadAction } from "./home-lead-actions";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { AnalyticsHome } from "@/modules/analytics/AnalyticsHome";
import { captureLeadSubmitted } from "@/modules/analytics/client";
import { Button } from "@/components/ui/button";
import {
  PUBLIC_LEAD_INITIAL_STATE,
  PUBLIC_LEAD_PLAN_LABELS,
  publicLeadPlanSchema,
  type PublicLeadField,
  type PublicLeadPlan,
} from "@/modules/support/public-lead";

const FIELDS: {
  name: Exclude<PublicLeadField, "plano">;
  label: string;
  autoComplete: string;
  inputMode?: "tel" | "text";
  type?: string;
  placeholder: string;
}[] = [
  { name: "restaurante", label: "Nome do restaurante", autoComplete: "organization", placeholder: "Ex.: Cantina da Maria" },
  { name: "nomeResponsavel", label: "Seu nome (responsável)", autoComplete: "name", placeholder: "Ex.: Maria Silva" },
  { name: "whatsapp", label: "WhatsApp / telefone", autoComplete: "tel", inputMode: "tel", type: "tel", placeholder: "Ex.: (47) 99999-9999" },
  { name: "cidade", label: "Cidade", autoComplete: "address-level2", placeholder: "Ex.: Blumenau - SC" },
];

export function HomeLeadForm() {
  const [state, formAction] = useFormState(submitHomeLeadAction, PUBLIC_LEAD_INITIAL_STATE);
  const [values, setValues] = useState<Record<string, string>>({
    restaurante: "",
    nomeResponsavel: "",
    whatsapp: "",
    cidade: "",
  });
  const [plano, setPlano] = useState<PublicLeadPlan>("indeciso");
  const [sent, setSent] = useState(false);
  // Token do Turnstile é de uso único: após recusa sem recarregar a
  // página, resetKey novo gera um token fresco para a próxima tentativa.
  const [turnstileReset, setTurnstileReset] = useState(0);
  const lastLeadStateRef = useRef(state);
  const formRef = useRef<HTMLFormElement>(null);
  const successRef = useRef<HTMLDivElement>(null);

  // CTA de um plano (?plano=grow#contratar) já deixa o plano escolhido.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("plano");
    const parsed = publicLeadPlanSchema.safeParse(fromUrl);
    if (parsed.success) setPlano(parsed.data);
  }, []);

  useEffect(() => {
    if (state.status === "success") {
      setSent(true);
      successRef.current?.focus();
      // lead_submitted só no sucesso confirmado pelo servidor, só o plano.
      if (lastLeadStateRef.current !== state) captureLeadSubmitted(plano);
    } else if (state.status === "error") {
      setTurnstileReset((n) => n + 1);
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
    }
    lastLeadStateRef.current = state;
    // plano é lido no momento do sucesso; não deve re-disparar o efeito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  if (sent && state.status === "success") {
    return (
      <>
      <AnalyticsHome />
      <div
        ref={successRef}
        tabIndex={-1}
        role="status"
        className="kg-alert-ok kg-pop flex flex-col items-start gap-3"
      >
        <p className="flex items-center gap-2.5 font-bold">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d="m5 13 4 4L19 7" /></svg>
          </span>
          Contato registrado.
        </p>
        <p>{state.message}</p>
        <button
          type="button"
          onClick={() => {
            setSent(false);
            setValues({ restaurante: "", nomeResponsavel: "", whatsapp: "", cidade: "" });
            setPlano("indeciso");
          }}
          className="inline-flex min-h-11 items-center rounded-full border border-current px-5 text-base font-bold transition-transform active:scale-[0.98]"
        >
          Enviar outro contato
        </button>
      </div>
      </>
    );
  }

  return (
    <form ref={formRef} action={formAction} noValidate className="relative flex min-w-0 flex-col gap-4">
      <AnalyticsHome />
      {state.status === "error" && state.message && (
        <p className="kg-alert-error kg-pop" role="alert">
          {state.message}
        </p>
      )}

      {FIELDS.map((f) => {
        const error = state.fieldErrors[f.name];
        const errorId = `lead-${f.name}-erro`;
        return (
          <div key={f.name} className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`lead-${f.name}`} className="text-sm font-semibold text-[var(--kg-text)]">
              {f.label}
            </label>
            <input
              id={`lead-${f.name}`}
              name={f.name}
              type={f.type ?? "text"}
              inputMode={f.inputMode}
              autoComplete={f.autoComplete}
              required
              placeholder={f.placeholder}
              value={values[f.name]}
              onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className="kg-input min-h-12"
            />
            {error && (
              <p id={errorId} className="text-sm font-semibold text-[var(--kg-danger)]">
                {error}
              </p>
            )}
          </div>
        );
      })}

      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor="lead-plano" className="text-sm font-semibold text-[var(--kg-text)]">
          Plano de interesse
        </label>
        <select
          id="lead-plano"
          name="plano"
          value={plano}
          onChange={(e) => setPlano(e.target.value as PublicLeadPlan)}
          aria-invalid={state.fieldErrors.plano ? true : undefined}
          aria-describedby={state.fieldErrors.plano ? "lead-plano-erro" : undefined}
          className="kg-input min-h-12"
        >
          {(Object.keys(PUBLIC_LEAD_PLAN_LABELS) as PublicLeadPlan[]).map((key) => (
            <option key={key} value={key}>
              {key === "indeciso"
                ? "Ainda não sei — quero ajuda para escolher"
                : PUBLIC_LEAD_PLAN_LABELS[key]}
            </option>
          ))}
        </select>
        {state.fieldErrors.plano && (
          <p id="lead-plano-erro" className="text-sm font-semibold text-[var(--kg-danger)]">
            {state.fieldErrors.plano}
          </p>
        )}
      </div>

      {/* Honeypot anti-spam: invisível e fora da navegação por teclado. */}
      <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="lead-site">Não preencha este campo</label>
        <input id="lead-site" name="site" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <TurnstileWidget resetKey={turnstileReset} />

      <Button type="submit" pendingLabel="Enviando…" className="min-h-12 w-full text-base">
        Quero conversar sobre a implantação
      </Button>
      <p className="text-sm leading-relaxed text-[var(--kg-muted)]">
        Ao enviar, seu contato fica registrado para a gente te chamar no WhatsApp.
        Ainda não há pagamento online: a cobrança é combinada na conversa.
      </p>
    </form>
  );
}
