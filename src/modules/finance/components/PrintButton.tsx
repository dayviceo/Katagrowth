"use client";

/** Botão que abre a impressão do navegador (salvar como PDF). */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="kg-btn-primary print:hidden"
    >
      Imprimir / salvar em PDF
    </button>
  );
}
