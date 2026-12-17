"use client";

/**
 * Acoes do convite pendente na tela Equipe: copiar o link e enviar no
 * WhatsApp (wa.me com mensagem pronta — quem envia e o dono; não e
 * automático). O token só aparece aqui logo após cadastrar/gerar novo
 * link, porque no banco fica apenas o hash.
 */
import { useState } from "react";

export function InviteLinkActions({
  url,
  whatsAppUrl,
}: {
  url: string;
  whatsAppUrl: string | null;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="mt-3 flex min-w-0 flex-col gap-2.5 border-t border-[var(--kg-border)] pt-3">
      <p className="text-base font-bold text-[var(--kg-text)]">Link do convite (vale 7 dias):</p>
      <p className="break-all rounded-lg bg-[var(--kg-surface-2)] px-3 py-2.5 text-sm leading-relaxed text-[var(--kg-text)]">{url}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copy}
          className="min-h-11 flex-1 rounded-full bg-[var(--kg-primary)] px-5 py-2.5 sm:flex-none text-base font-bold text-white transition-colors hover:bg-[var(--kg-primary-hover)]"
        >
          {copied ? "Link copiado" : "Copiar link do convite"}
        </button>
        {whatsAppUrl ? (
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-5 py-2.5 sm:flex-none text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)]"
          >
            Enviar no WhatsApp
          </a>
        ) : (
          <span className="self-center text-sm leading-relaxed text-[var(--kg-muted)]">
            Cadastre o telefone/WhatsApp do funcionário para enviar direto pelo WhatsApp.
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-[var(--kg-muted)]">
        Se o e-mail automático estiver ligado, o convite já foi enviado por e-mail; copiar link e WhatsApp continuam como alternativa.
      </p>
    </div>
  );
}
