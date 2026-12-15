"use client";

/**
 * Cartao de QR Code (Fase 7): desenho real a partir da matriz de
 * modulos, baixar SVG e copiar o link — os dois funcionam de
 * verdade no navegador. Sem imagem falsa.
 */
import { useState } from "react";
import { qrModules, qrSvgDataUrl } from "@/modules/qr/url";

export function QrCard({
  title,
  url,
  downloadName,
}: {
  title: string;
  url: string;
  downloadName: string;
}) {
  const [copied, setCopied] = useState(false);
  const modules = qrModules(url);
  const count = modules.length;
  const margin = 2;
  const size = count + margin * 2;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-neutral-200 bg-white p-4 text-center">
      <p className="text-sm font-semibold">{title}</p>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-44 w-44"
        role="img"
        aria-label={`QR Code: ${title}`}
        shapeRendering="crispEdges"
      >
        <rect width={size} height={size} fill="#ffffff" />
        {modules.map((row, r) =>
          row.map((dark, c) =>
            dark ? (
              <rect key={`${r}-${c}`} x={c + margin} y={r + margin} width={1} height={1} fill="#000000" />
            ) : null,
          ),
        )}
      </svg>
      <p className="w-full break-all text-xs text-neutral-500">{url}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <a
          href={qrSvgDataUrl(url)}
          download={downloadName}
          className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium hover:bg-neutral-50"
        >
          Baixar SVG
        </a>
        <button
          type="button"
          onClick={copyLink}
          className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium hover:bg-neutral-50"
        >
          {copied ? "Link copiado" : "Copiar link"}
        </button>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium hover:bg-neutral-50"
        >
          Abrir
        </a>
      </div>
    </div>
  );
}
