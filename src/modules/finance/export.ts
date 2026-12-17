/**
 * finance/export - CSV pt-BR do período (P0 2026-12-17).
 * Separador ";" + BOM UTF-8 para o Excel brasileiro abrir com
 * acentos e colunas certas; valores em reais com vírgula decimal.
 * Só dados reais já lidos do tenant da sessão — nada inventado.
 */
import {
  CATEGORY_LABELS,
  PAYMENT_BUCKET_LABELS,
  paymentBucket,
  spDateKey,
  type FinanceEntry,
  type FinanceOrder,
} from "./calc";
import { FULFILLMENT_LABELS, ORDER_STATUS_LABELS } from "@/modules/orders/types";

export const CSV_BOM = "﻿";

function csvCell(value: string | number): string {
  const text = String(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvRow(cells: (string | number)[]): string {
  return cells.map(csvCell).join(";");
}

/** Centavos -> "1234,56" (sem símbolo, p/ planilha somar). */
export function centsToCsv(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

function dateBr(key: string): string {
  return `${key.slice(8, 10)}/${key.slice(5, 7)}/${key.slice(0, 4)}`;
}

export function ordersCsv(orders: FinanceOrder[]): string {
  const lines = [
    csvRow(["Código", "Data", "Status", "Tipo", "Forma de pagamento", "Itens", "Cupom", "Desconto (R$)", "Total (R$)"]),
  ];
  const sorted = [...orders].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const o of sorted) {
    const items = o.items
      .map((i) => `${i.quantity}x ${i.product_name ?? "Item sem nome"}`)
      .join(", ");
    lines.push(
      csvRow([
        o.short_code ?? o.id.slice(0, 8),
        dateBr(spDateKey(new Date(o.created_at))),
        ORDER_STATUS_LABELS[o.status] ?? o.status,
        FULFILLMENT_LABELS[o.fulfillment] ?? o.fulfillment,
        PAYMENT_BUCKET_LABELS[paymentBucket(o.payment_method)],
        items,
        o.coupon_code ?? "",
        centsToCsv(-(o.discount_cents ?? 0)),
        centsToCsv(o.total_cents),
      ]),
    );
  }
  return CSV_BOM + lines.join("\r\n") + "\r\n";
}

export function entriesCsv(entries: FinanceEntry[]): string {
  const lines = [csvRow(["Data", "Tipo", "Descrição", "Categoria", "Valor (R$)", "Vencimento", "Situação"])];
  const sorted = [...entries].sort(
    (a, b) => a.entry_date.localeCompare(b.entry_date) || a.description.localeCompare(b.description),
  );
  for (const e of sorted) {
    lines.push(
      csvRow([
        dateBr(e.entry_date),
        e.kind === "expense" ? "Despesa" : "Outra receita",
        e.description,
        CATEGORY_LABELS[e.category] ?? e.category,
        centsToCsv(e.kind === "expense" ? -e.amount_cents : e.amount_cents),
        dateBr(e.due_date ?? e.entry_date),
        e.paid_at === null ? "Previsto" : "Realizado",
      ]),
    );
  }
  return CSV_BOM + lines.join("\r\n") + "\r\n";
}
