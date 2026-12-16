"use client";

/**
 * Acoes do convite pendente na tela Equipe: copiar o link e enviar no
 * WhatsApp (wa.me com mensagem pronta — quem envia e o dono; nao e
 * automatico). O token so aparece aqui logo apos cadastrar/gerar novo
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
    <div className="mt-3 flex min-w-0 flex-col gap-2.5 rounded-2xl border border-ink-200 bg-cream-100 p-4">
      <p className="text-base font-bold text-ink-950">Link do convite (vale 7 dias):</p>
      <p className="break-all rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-sm leading-relaxed text-ink-900">{url}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copy}
          className="min-h-11 rounded-full bg-brand-600 px-5 py-2.5 text-base font-bold text-white transition-colors hover:bg-brand-700"
        >
          {copied ? "Link copiado" : "Copiar link do convite"}
        </button>
        {whatsAppUrl ? (
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-full border border-ink-300 bg-white px-5 py-2.5 text-base font-bold text-ink-900 transition-colors hover:bg-cream-100"
          >
            Enviar no WhatsApp
          </a>
        ) : (
          <span className="self-center text-sm leading-relaxed text-ink-700">
            Cadastre o telefone/WhatsApp do funcionario para enviar direto pelo WhatsApp.
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-ink-600">
        Se o e-mail automatico estiver ligado, o convite ja foi enviado por e-mail; copiar link e WhatsApp continuam como alternativa. SMS automatico nao e ligado (sem opcao gratuita confiavel).
      </p>
    </div>
  );
}
