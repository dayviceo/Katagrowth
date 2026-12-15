"use client";

/**
 * FOOD ORDER - carrinho + checkout no menu publico.
 * Totais aqui sao EXIBICAO: o servidor recalcula tudo a partir do
 * banco (preco do cliente nunca e confiavel). Pagamento apenas
 * registrado (Pix/dinheiro/cartao na entrega ou mesa), sem gateway.
 * Carrinho persiste no aparelho (localStorage por restaurante).
 */
import { useEffect, useMemo, useState } from "react";
import { formatBRL } from "@/lib/format";
import type { MenuAddonGroup, MenuProduct } from "@/modules/menu/types";
import type { Fulfillment, OrderSettings, PaymentMethod } from "@/modules/orders/types";
import { PAYMENT_LABELS } from "@/modules/orders/types";

export interface CartLine {
  key: string;
  productId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  note: string | null;
  addons: { id: string; name: string; priceCents: number }[];
}

export function lineTotalCents(line: CartLine): number {
  return (line.unitPriceCents + line.addons.reduce((n, a) => n + a.priceCents, 0)) * line.quantity;
}

export function useCart(tenantSlug: string) {
  const storageKey = `katagrowth-cart-${tenantSlug}`;
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) setLines(JSON.parse(raw) as CartLine[]);
    } catch {
      /* carrinho corrompido: comeca vazio */
    }
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(lines));
    } catch {
      /* sem storage: carrinho so em memoria */
    }
  }, [lines, loaded, storageKey]);

  return {
    lines,
    add(line: Omit<CartLine, "key">) {
      setLines((prev) => [...prev, { ...line, key: crypto.randomUUID() }]);
    },
    setQuantity(key: string, quantity: number) {
      setLines((prev) =>
        quantity <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, quantity } : l)),
      );
    },
    remove(key: string) {
      setLines((prev) => prev.filter((l) => l.key !== key));
    },
    clear() {
      setLines([]);
    },
    count: lines.reduce((n, l) => n + l.quantity, 0),
    subtotalCents: lines.reduce((n, l) => n + lineTotalCents(l), 0),
  };
}

/* ---------------- modal do produto (adicionais/qtd/obs) ---------------- */

export function ProductOrderModal({
  product,
  groups,
  onClose,
  onConfirm,
}: {
  product: MenuProduct;
  groups: MenuAddonGroup[];
  onClose: () => void;
  onConfirm: (line: Omit<CartLine, "key">) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [chosen, setChosen] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);

  const chosenAddons = useMemo(
    () =>
      groups.flatMap((g) =>
        (chosen[g.id] ?? []).map((optionId) => {
          const option = g.options.find((o) => o.id === optionId)!;
          return { id: option.id, name: option.name, priceCents: option.extra_price_cents };
        }),
      ),
    [groups, chosen],
  );
  const total = (product.price_cents + chosenAddons.reduce((n, a) => n + a.priceCents, 0)) * quantity;

  function toggle(group: MenuAddonGroup, optionId: string) {
    setError(null);
    setChosen((prev) => {
      const current = prev[group.id] ?? [];
      if (current.includes(optionId)) return { ...prev, [group.id]: current.filter((id) => id !== optionId) };
      if (group.max_choices === 1) return { ...prev, [group.id]: [optionId] };
      if (current.length >= group.max_choices) return prev;
      return { ...prev, [group.id]: [...current, optionId] };
    });
  }

  function confirm() {
    for (const group of groups) {
      const min = group.is_required ? Math.max(1, group.min_choices) : group.min_choices;
      if ((chosen[group.id]?.length ?? 0) < min) {
        setError(`Escolha ${min} opcao(oes) em "${group.name}".`);
        return;
      }
    }
    onConfirm({
      productId: product.id,
      name: product.name,
      unitPriceCents: product.price_cents,
      quantity,
      note: note.trim() || null,
      addons: chosenAddons,
    });
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={product.name}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 text-neutral-900 sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold leading-snug">{product.name}</h3>
            {product.description && <p className="mt-1 text-sm text-neutral-600">{product.description}</p>}
            <p className="mt-1 font-bold text-[var(--menu-primary)]">{formatBRL(product.price_cents)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-full border border-neutral-300 px-3 py-1 text-sm">
            Fechar
          </button>
        </div>

        {groups.map((group) => (
          <fieldset key={group.id} className="mt-5">
            <legend className="font-semibold">
              {group.name}{" "}
              <span className="text-xs font-normal text-neutral-500">
                {group.is_required || group.min_choices > 0 ? "obrigatorio" : "opcional"}
                {group.max_choices > 1 ? ` · ate ${group.max_choices}` : ""}
              </span>
            </legend>
            <div className="mt-2 flex flex-col gap-2">
              {group.options.map((option) => {
                const active = (chosen[group.id] ?? []).includes(option.id);
                return (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-sm ${active ? "border-[var(--menu-primary)] bg-neutral-50" : "border-neutral-200"}`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type={group.max_choices === 1 ? "radio" : "checkbox"}
                        name={`addon-${group.id}`}
                        checked={active}
                        onChange={() => toggle(group, option.id)}
                      />
                      {option.name}
                    </span>
                    <span className="font-medium">{option.extra_price_cents > 0 ? `+ ${formatBRL(option.extra_price_cents)}` : "Gratis"}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}

        <label className="mt-5 block text-sm font-semibold">
          Observacao
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="Ex.: sem cebola, ponto da carne..."
            className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-base font-normal"
          />
        </label>

        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

        <div className="mt-5 flex items-center gap-3">
          <div className="flex items-center gap-2" aria-label="Quantidade">
            <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="h-10 w-10 rounded-full border border-neutral-300 text-lg" aria-label="Diminuir">
              −
            </button>
            <span className="w-6 text-center font-bold">{quantity}</span>
            <button type="button" onClick={() => setQuantity((q) => Math.min(50, q + 1))} className="h-10 w-10 rounded-full border border-neutral-300 text-lg" aria-label="Aumentar">
              +
            </button>
          </div>
          <button
            type="button"
            onClick={confirm}
            className="flex-1 rounded-full bg-[var(--menu-primary)] px-4 py-3 font-semibold text-white"
          >
            Adicionar · {formatBRL(total)}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- carrinho + checkout ---------------- */

export function CartDrawer({
  lines,
  subtotalCents,
  settings,
  tenantSlug,
  tableNumber,
  qrToken,
  onClose,
  onSetQuantity,
  onRemove,
  onPlaced,
}: {
  lines: CartLine[];
  subtotalCents: number;
  settings: OrderSettings;
  tenantSlug: string;
  tableNumber: number | null;
  qrToken: string | null;
  onClose: () => void;
  onSetQuantity: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
  onPlaced: (publicToken: string) => void;
}) {
  const isTable = tableNumber !== null && !!qrToken;
  const [fulfillment, setFulfillment] = useState<Fulfillment>(isTable ? "table" : "delivery");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [reference, setReference] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("pix");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const fee = fulfillment === "delivery" ? settings.deliveryFeeCents : 0;
  const total = subtotalCents + fee;
  const belowMinimum = settings.minOrderCents > 0 && subtotalCents < settings.minOrderCents;

  async function submit() {
    setError(null);
    if (fulfillment === "delivery" && (!name.trim() || phone.replace(/\D/g, "").length < 10 || address.trim().length < 8)) {
      setError("Para delivery, informe nome, telefone/WhatsApp e endereco completo.");
      return;
    }
    if (fulfillment === "pickup" && !name.trim()) {
      setError("Informe seu nome para retirada.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tenantSlug,
          fulfillment,
          qrToken: fulfillment === "table" ? qrToken : null,
          customerName: name.trim() || null,
          customerPhone: phone.trim() || null,
          deliveryAddress: fulfillment === "delivery" ? address.trim() : null,
          addressReference: fulfillment === "delivery" ? reference.trim() || null : null,
          paymentMethod: payment,
          notes: notes.trim() || null,
          idempotencyKey,
          items: lines.map((l) => ({
            productId: l.productId,
            quantity: l.quantity,
            note: l.note,
            addonOptionIds: l.addons.map((a) => a.id),
          })),
        }),
      });
      const payload = (await res.json().catch(() => null)) as { publicToken?: string; error?: string } | null;
      if (!res.ok || !payload?.publicToken) {
        setError(payload?.error ?? "Nao foi possivel enviar o pedido. Tente de novo.");
        return;
      }
      onPlaced(payload.publicToken);
    } catch {
      setError("Sem conexao para enviar o pedido. Confira a internet e tente de novo.");
    } finally {
      setSending(false);
    }
  }

  const inputClass = "mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-base font-normal";

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label="Seu pedido">
      <div className="max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 text-neutral-900 sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold">Seu pedido{isTable ? ` · Mesa ${tableNumber}` : ""}</h3>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-full border border-neutral-300 px-3 py-1 text-sm">
            Fechar
          </button>
        </div>

        {lines.length === 0 ? (
          <p className="mt-4 text-sm text-neutral-600">Carrinho vazio. Adicione itens do cardapio.</p>
        ) : (
          <>
            <ul className="mt-4 flex flex-col gap-3">
              {lines.map((line) => (
                <li key={line.key} className="rounded-xl border border-neutral-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold leading-snug">{line.name}</p>
                      {line.addons.map((a) => (
                        <p key={a.id} className="text-xs text-neutral-600">
                          + {a.name}
                          {a.priceCents > 0 ? ` (${formatBRL(a.priceCents)})` : ""}
                        </p>
                      ))}
                      {line.note && <p className="text-xs italic text-neutral-500">Obs.: {line.note}</p>}
                    </div>
                    <p className="font-bold">{formatBRL(lineTotalCents(line))}</p>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button type="button" onClick={() => onSetQuantity(line.key, line.quantity - 1)} className="h-8 w-8 rounded-full border border-neutral-300" aria-label="Diminuir">
                      −
                    </button>
                    <span className="w-6 text-center text-sm font-bold">{line.quantity}</span>
                    <button type="button" onClick={() => onSetQuantity(line.key, Math.min(50, line.quantity + 1))} className="h-8 w-8 rounded-full border border-neutral-300" aria-label="Aumentar">
                      +
                    </button>
                    <button type="button" onClick={() => onRemove(line.key)} className="ml-auto text-sm text-red-700 underline underline-offset-2">
                      Remover
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {!isTable && (
              <div className="mt-5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Como quer receber">
                {(
                  [
                    ["delivery", "Delivery"],
                    ["pickup", "Retirada"],
                  ] as [Fulfillment, string][]
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFulfillment(value)}
                    className={`rounded-full border px-4 py-2.5 text-sm font-semibold ${fulfillment === value ? "border-[var(--menu-primary)] bg-[var(--menu-primary)] text-white" : "border-neutral-300"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-3">
              <label className="text-sm font-semibold">
                Seu nome{fulfillment === "table" ? " (opcional)" : ""}
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inputClass} autoComplete="name" />
              </label>
              {fulfillment !== "table" && (
                <label className="text-sm font-semibold">
                  Telefone / WhatsApp
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} className={inputClass} inputMode="tel" autoComplete="tel" />
                </label>
              )}
              {fulfillment === "delivery" && (
                <>
                  <label className="text-sm font-semibold">
                    Endereco completo
                    <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} className={inputClass} placeholder="Rua, numero, bairro" autoComplete="street-address" />
                  </label>
                  <label className="text-sm font-semibold">
                    Referencia (opcional)
                    <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200} className={inputClass} />
                  </label>
                </>
              )}
              <label className="text-sm font-semibold">
                Observacao do pedido (opcional)
                <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={inputClass} />
              </label>
              <fieldset>
                <legend className="text-sm font-semibold">Pagamento</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPayment(method)}
                      className={`rounded-full border px-3 py-2 text-sm font-medium ${payment === method ? "border-[var(--menu-primary)] bg-[var(--menu-primary)] text-white" : "border-neutral-300"}`}
                    >
                      {PAYMENT_LABELS[method]}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-neutral-500">
                  Pagamento feito direto com o restaurante (na entrega, na retirada ou na mesa). Nenhuma cobranca online aqui.
                </p>
              </fieldset>
            </div>

            <dl className="mt-5 space-y-1 border-t border-neutral-200 pt-4 text-sm">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd>{formatBRL(subtotalCents)}</dd>
              </div>
              {fulfillment === "delivery" && (
                <div className="flex justify-between">
                  <dt>Taxa de entrega</dt>
                  <dd>{fee > 0 ? formatBRL(fee) : "Gratis"}</dd>
                </div>
              )}
              {settings.etaMinutes && (
                <div className="flex justify-between text-neutral-600">
                  <dt>Tempo estimado</dt>
                  <dd>{settings.etaMinutes} min</dd>
                </div>
              )}
              <div className="flex justify-between text-base font-bold">
                <dt>Total</dt>
                <dd>{formatBRL(total)}</dd>
              </div>
              <p className="text-xs text-neutral-500">Valores confirmados pelo restaurante ao receber o pedido.</p>
            </dl>

            {belowMinimum && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Pedido minimo de {formatBRL(settings.minOrderCents)}. Adicione mais itens.
              </p>
            )}
            {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

            <button
              type="button"
              disabled={sending || belowMinimum || !settings.accepting}
              onClick={submit}
              className="mt-4 w-full rounded-full bg-[var(--menu-primary)] px-4 py-3.5 font-semibold text-white disabled:opacity-50"
            >
              {sending ? "Enviando pedido..." : settings.accepting ? `Enviar pedido · ${formatBRL(total)}` : "Restaurante nao esta aceitando pedidos"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
