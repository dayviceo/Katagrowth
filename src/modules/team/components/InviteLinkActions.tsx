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
    <div className="mt-3 flex flex-col gap-2 rounded-lg border border-green-300 bg-green-50 p-3">
      <p className="text-sm font-semibold text-green-900">Link do convite (vale 7 dias):</p>
      <p className="break-all text-xs text-green-900">{url}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copy}
          className="rounded-full bg-green-700 px-4 py-2 text-sm font-semibold text-white"
        >
          {copied ? "Link copiado" : "Copiar link do convite"}
        </button>
        {whatsAppUrl ? (
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-green-700 px-4 py-2 text-sm font-semibold text-green-800"
          >
            Enviar no WhatsApp
          </a>
        ) : (
          <span className="text-xs text-green-900">
            Cadastre o telefone/WhatsApp do funcionario para enviar direto pelo WhatsApp.
          </span>
        )}
      </div>
      <p className="text-xs text-green-800">
        Se o e-mail automatico estiver ligado, o convite ja foi enviado por e-mail; copiar link e WhatsApp continuam como alternativa. SMS automatico nao e ligado (sem opcao gratuita confiavel).
      </p>
    </div>
  );
}
