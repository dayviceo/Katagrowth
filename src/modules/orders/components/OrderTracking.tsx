"use client";

/** FOOD ORDER - confirmacao e acompanhamento do cliente (polling). */
import { useCallback, useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";
import {
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  type OrderStatus,
  type OrderWithItems,
} from "@/modules/orders/types";

const STATUS_FLOW: OrderStatus[] = ["received", "accepted", "preparing", "completed"];

export function OrderTracking({ token }: { token: string }) {
  const [order, setOrder] = useState<OrderWithItems | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${token}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Pedido nao encontrado. Confira o link.");
        return;
      }
      setOrder((await res.json()) as OrderWithItems);
      setError(null);
    } catch {
      setError("Sem conexao para atualizar o status.");
    }
  }, [token]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 8000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!order) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Seu pedido</h1>
        <p className="mt-3 text-neutral-600">{error ?? "Carregando..."}</p>
      </main>
    );
  }

  const stepIndex = STATUS_FLOW.indexOf(order.status);
  return (
    <main className="mx-auto max-w-lg px-4 py-10">
      <div className="text-center">
        <p className="text-sm font-medium text-neutral-500">Pedido confirmado</p>
        <h1 className="mt-1 text-3xl font-bold">{order.short_code ?? "Pedido"}</h1>
        <p className="mt-2 text-neutral-700">
          {FULFILLMENT_LABELS[order.fulfillment]}
          {order.fulfillment === "table" && order.table_number !== null ? ` · Mesa ${order.table_number}` : ""}
        </p>
        {order.fulfillment === "delivery" && order.delivery_address && (
          <p className="mt-1 text-sm text-neutral-600">Entrega: {order.delivery_address}</p>
        )}
      </div>

      {order.status === "cancelled" ? (
        <p className="mt-8 rounded-2xl bg-red-50 px-4 py-3 text-center font-semibold text-red-800">
          Este pedido foi cancelado pelo restaurante.
        </p>
      ) : (
        <ol className="mt-8 flex items-center justify-between" aria-label="Status do pedido">
          {STATUS_FLOW.map((status, i) => (
            <li key={status} className="flex flex-1 flex-col items-center gap-1 text-center">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${i <= stepIndex ? "bg-green-600 text-white" : "bg-neutral-200 text-neutral-500"}`}
              >
                {i + 1}
              </span>
              <span className={`text-xs ${i <= stepIndex ? "font-semibold" : "text-neutral-500"}`}>
                {ORDER_STATUS_LABELS[status]}
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 text-center text-xs text-neutral-500">Esta pagina atualiza sozinha. Guarde o link para acompanhar.</p>

      <section className="mt-8 rounded-2xl border border-neutral-200 p-4" aria-label="Resumo">
        <h2 className="font-semibold">Resumo</h2>
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {order.items.map((item) => (
            <li key={item.id}>
              <div className="flex justify-between gap-3">
                <span>
                  {item.quantity}x {item.product_name ?? "Item"}
                </span>
                <span>
                  {formatBRL(
                    (item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity,
                  )}
                </span>
              </div>
              {item.addons.map((a) => (
                <p key={a.id} className="text-xs text-neutral-600">
                  + {a.addon_name ?? "Adicional"}
                  {a.price_cents > 0 ? ` (${formatBRL(a.price_cents)})` : ""}
                </p>
              ))}
              {item.note && <p className="text-xs italic text-neutral-500">Obs.: {item.note}</p>}
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 border-t border-neutral-200 pt-3 text-sm">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatBRL(order.subtotal_cents)}</dd>
          </div>
          {order.delivery_fee_cents > 0 && (
            <div className="flex justify-between">
              <dt>Taxa de entrega</dt>
              <dd>{formatBRL(order.delivery_fee_cents)}</dd>
            </div>
          )}
          <div className="flex justify-between text-base font-bold">
            <dt>Total</dt>
            <dd>{formatBRL(order.total_cents)}</dd>
          </div>
          {order.payment_method && (
            <p className="pt-1 text-xs text-neutral-500">
              Pagamento: {PAYMENT_LABELS[order.payment_method]} — direto com o restaurante.
            </p>
          )}
        </dl>
      </section>
      {error && <p className="mt-3 text-center text-sm text-amber-700">{error}</p>}
    </main>
  );
}
