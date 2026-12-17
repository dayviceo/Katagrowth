"use client";

/**
 * FOOD ORDER - carrinho + checkout no menu público.
 * Totais aqui são EXIBIÇÃO: o servidor recalcula tudo a partir do
 * banco (preço do cliente nunca é confiável). Pagamento apenas
 * registrado (Pix/dinheiro/cartão na entrega ou mesa), sem gateway.
 * Carrinho persiste no aparelho (localStorage por restaurante).
 */
import { createClient } from "@/lib/supabase/client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Dialog } from "@/components/ui/dialog";
import { adjustForContrast, isValidHexColor, menuColorVars } from "@/modules/menu/helpers";
import { formatBRL } from "@/lib/format";
import type { MenuAddonGroup, MenuDeliveryZone, MenuProduct, MenuTable } from "@/modules/menu/types";
import type { Fulfillment, OrderSettings, PaymentMethod } from "@/modules/orders/types";
import { FULFILLMENT_LABELS, PAYMENT_LABELS } from "@/modules/orders/types";
import {
  CUSTOMER_PROFILE_KEY,
  checkoutBlockingErrors,
  checkoutDraftStorageKey,
  checkoutMissingLabels,
  firstCheckoutErrorField,
  formatPhoneBR,
  parseCheckoutDraft,
  parseCustomerProfile,
  serializeCustomerProfile,
  validateCheckoutFields,
  type CheckoutDraft,
  type CheckoutField,
} from "@/modules/orders/customer";
import {
  cepDigits,
  composeAddress,
  fetchCep,
  formatCep,
  isValidCep,
  shouldFillAddress,
} from "@/modules/orders/cep";
import { resolveDeliveryZone, zoneFromRow, type GeoPoint } from "@/modules/delivery/zones";
import { composeStructuredAddress, geocodeAddress } from "@/modules/delivery/geo";
import { DeliveryMap } from "@/modules/delivery/components/DeliveryMap";
import { playUiSound } from "@/lib/sound";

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
      /* carrinho corrompido: começa vazio */
    }
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(lines));
    } catch {
      /* sem storage: carrinho só em memória */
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

/* ---------------- marca do restaurante no diálogo ----------------
 * A casca única (Dialog) renderiza em portal no <body>: as variáveis
 * --menu-* do cardápio NÃO chegam aqui. A cor da marca vem por prop e
 * vira variáveis locais com contraste calculado (menuColorVars):
 * - --client-primary: fundo da ação primária (escurecida p/ texto
 *   branco ≥4,7:1 nos dois temas — fundo chapado não depende do tema);
 * - --client-accent: texto de destaque sobre a superfície do tema
 *   atual (claro: sobre branco; escuro: clareada sobre a superfície
 *   escura) — nenhuma cor única passa AA nos dois fundos.
 * Sem cor válida, as classes caem nos tokens --kg-* (fallback). */
function useIsDarkTheme(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const rootEl = document.documentElement;
    const update = () => setDark(rootEl.dataset.theme === "dark");
    update();
    const observer = new MutationObserver(update);
    observer.observe(rootEl, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

function useClientBrandStyle(brandColor?: string | null): CSSProperties | undefined {
  const dark = useIsDarkTheme();
  if (!isValidHexColor(brandColor)) return undefined;
  const vars = menuColorVars(brandColor);
  return {
    "--client-primary": vars["--menu-primary-strong"],
    "--client-on-primary": "#ffffff",
    "--client-accent": adjustForContrast(brandColor, dark ? "#1a211d" : "#ffffff", 4.7),
  } as CSSProperties;
}

/* ---------------- modal do produto (adicionais/qtd/obs) ---------------- */

export function ProductOrderModal({
  product,
  groups,
  brandColor,
  onClose,
  onConfirm,
}: {
  product: MenuProduct;
  groups: MenuAddonGroup[];
  /** Cor da marca do restaurante (#rrggbb) p/ ação primária AA. */
  brandColor?: string | null;
  onClose: () => void;
  onConfirm: (line: Omit<CartLine, "key">) => void;
}) {
  const brandStyle = useClientBrandStyle(brandColor);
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
        setError(`Escolha ${min} opção(ões) em "${group.name}".`);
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
    <Dialog
      onClose={onClose}
      label={product.name}
      panelClassName="max-h-[92dvh] w-full min-w-0 max-w-lg overflow-y-auto overscroll-contain rounded-t-[20px] bg-[var(--kg-surface)] text-[var(--kg-text)] shadow-[var(--kg-shadow-lg)] sm:rounded-[4px_20px_20px_20px]"
    >
      <div style={brandStyle}>
        {product.image_url ? (
          <div className="relative">
            {/* Foto real aprovada do produto — nunca imagem gerada. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={product.image_url} alt={product.name} className="h-40 w-full object-cover sm:h-52" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-[10px] bg-[var(--kg-text)] text-lg font-bold text-[var(--kg-bg)] transition-transform active:scale-95"
            >
              ✕
            </button>
          </div>
        ) : (
          // Sem foto aprovada: faixa elegante com o monograma do
          // produto na cor do restaurante — nunca imagem inventada.
          <div
            className="relative flex h-28 items-center justify-center bg-[color-mix(in_srgb,var(--client-primary,var(--kg-primary))_14%,var(--kg-surface))]"
            aria-hidden="true"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-[10px] bg-[var(--kg-surface)] text-2xl font-extrabold text-[var(--client-accent,var(--kg-on-primary-soft))] shadow-[var(--kg-shadow)]">
              {product.name.trim().charAt(0).toUpperCase() || "?"}
            </span>
            <span className="absolute left-1/2 top-3 h-1.5 w-12 -translate-x-1/2 rounded-[10px] bg-[var(--kg-border)]" />
          </div>
        )}
        <div className="px-4 pt-4 sm:p-5 sm:pb-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="break-words text-xl font-extrabold leading-snug tracking-tight">{product.name}</h3>
            {product.description && <p className="mt-1 break-words text-base leading-relaxed text-[var(--kg-muted)]">{product.description}</p>}
            <p className="mt-2.5 inline-block rounded-[10px] border border-[var(--kg-border)] bg-[var(--kg-bg)] px-3 py-1 text-lg font-extrabold tabular-nums text-[var(--kg-text)]">
              {formatBRL(product.price_cents)}
            </p>
          </div>
          {!product.image_url && (
            <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-base font-bold text-[var(--kg-text)] transition hover:bg-[var(--kg-surface-2)] active:scale-95">
              ✕
            </button>
          )}
        </div>

        {groups.map((group) => (
          <fieldset key={group.id} className="mt-5">
            <legend className="flex flex-wrap items-center gap-2 break-words font-extrabold tracking-tight">
              {group.name}
              <span
                className={`rounded-[10px] px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide ${
                  group.is_required || group.min_choices > 0
                    ? "border border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)]"
                    : "bg-[var(--kg-surface-2)] text-[var(--kg-muted)]"
                }`}
              >
                {group.is_required || group.min_choices > 0 ? "obrigatório" : "opcional"}
                {group.max_choices > 1 ? ` · até ${group.max_choices}` : ""}
              </span>
              <span className="text-sm font-semibold text-[var(--kg-muted)]">
                {group.max_choices === 1
                  ? "Escolha 1 opção"
                  : `Escolha até ${group.max_choices} · ${(chosen[group.id]?.length ?? 0)}/${group.max_choices} escolhidas`}
              </span>
            </legend>
            <div className="mt-2 flex flex-col gap-2">
              {group.options.map((option) => {
                const active = (chosen[group.id] ?? []).includes(option.id);
                return (
                  <label
                    key={option.id}
                    className={`flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-base text-[var(--kg-text)] transition-colors ${active ? "border-2 border-[var(--client-primary,var(--kg-primary))] bg-[color-mix(in_srgb,var(--client-primary,var(--kg-primary))_10%,var(--kg-surface))] font-semibold" : "border-[var(--kg-border-strong)] bg-[var(--kg-surface)] hover:border-[var(--kg-text)]"}`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <input
                        className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]"
                        type={group.max_choices === 1 ? "radio" : "checkbox"}
                        name={`addon-${group.id}`}
                        checked={active}
                        onChange={() => toggle(group, option.id)}
                      />
                      <span className="min-w-0 break-words">{option.name}</span>
                    </span>
                    <span className={`shrink-0 whitespace-nowrap tabular-nums ${option.extra_price_cents > 0 ? "font-bold text-[var(--client-accent,var(--kg-on-primary-soft))]" : "font-semibold text-[var(--kg-on-primary-soft)]"}`}>{option.extra_price_cents > 0 ? `+ ${formatBRL(option.extra_price_cents)}` : "Grátis"}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}

        <label className="mt-5 block text-base font-semibold text-[var(--kg-text)]">
          Observação
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="Ex.: sem cebola, ponto da carne..."
            className="kg-input mt-1 min-w-0 font-normal"
          />
        </label>

        {error && <p id="produto-erro" className="kg-alert-error mt-4" role="alert">{error}</p>}

        <div className="sticky bottom-0 -mx-4 mt-5 flex items-center gap-3 border-t-2 border-dashed border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_28px_-20px_rgba(0,0,0,0.45)] sm:-mx-5 sm:px-5">
          <div className="flex items-center gap-2" aria-label="Quantidade">
            <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-xl font-bold text-[var(--kg-text)] transition hover:bg-[var(--kg-surface-2)] active:scale-95" aria-label="Diminuir">
              −
            </button>
            <span className="w-7 text-center text-lg font-extrabold tabular-nums">{quantity}</span>
            <button type="button" onClick={() => setQuantity((q) => Math.min(50, q + 1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-xl font-bold text-[var(--kg-text)] transition hover:bg-[var(--kg-surface-2)] active:scale-95" aria-label="Aumentar">
              +
            </button>
          </div>
          <button
            type="button"
            onClick={confirm}
            className="min-h-[3.25rem] min-w-0 flex-1 rounded-[10px] bg-[var(--client-primary,var(--kg-primary))] px-4 py-3 text-base font-extrabold tabular-nums text-[var(--client-on-primary,var(--kg-on-primary))] shadow-[0_14px_28px_-14px_rgba(0,0,0,0.55)] transition hover:brightness-110 active:scale-[0.98]"
          >
            Adicionar · {formatBRL(total)}
          </button>
        </div>
        </div>
      </div>
    </Dialog>
  );
}

/* ---------------- carrinho + checkout ---------------- */

/** "seu nome, telefone/WhatsApp válido e endereço completo" */
function joinMissing(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} e ${labels[labels.length - 1]}`;
}

export function CartDrawer({
  lines,
  subtotalCents,
  settings,
  tenantSlug,
  tableNumber,
  qrToken,
  tables = [],
  deliveryZones = [],
  brandColor,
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
  /** Mesas ativas para escolha manual (troca de modo sem perder nada). */
  tables?: MenuTable[];
  /** Zonas de entrega ativas p/ prévia de taxa (servidor recalcula). */
  deliveryZones?: MenuDeliveryZone[];
  /** Cor da marca do restaurante (#rrggbb) p/ ação primária AA. */
  brandColor?: string | null;
  onClose: () => void;
  onSetQuantity: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
  onPlaced: (publicToken: string) => void;
}) {
  const hasQrTable = tableNumber !== null && !!qrToken;
  const [fulfillment, setFulfillment] = useState<Fulfillment>(hasQrTable ? "table" : "delivery");
  const [selectedTableId, setSelectedTableId] = useState<string>("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [cep, setCep] = useState("");
  const [cepSearching, setCepSearching] = useState(false);
  const [cepMessage, setCepMessage] = useState<{ tone: "info" | "success" | "error"; text: string } | null>(null);
  const [address, setAddress] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [district, setDistrict] = useState("");
  const [complement, setComplement] = useState("");
  const [city, setCity] = useState("");
  const [uf, setUf] = useState("");
  const [destination, setDestination] = useState<GeoPoint | null>(null);
  const [reference, setReference] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("pix");
  const [notes, setNotes] = useState("");
  // Cupom (0027): preview valida no servidor sem reservar; ao fechar,
  // o servidor precifica do banco e reserva o uso — desconto daqui é
  // só prévia e cai se o subtotal mudar.
  const [couponInput, setCouponInput] = useState("");
  const [couponApplied, setCouponApplied] = useState<{ code: string; discountCents: number; subtotalCents: number } | null>(null);
  const [couponMessage, setCouponMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [couponApplying, setCouponApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Erro aparece junto do campo depois que ele foi tocado (onBlur) ou
  // numa tentativa de envio; corrigir apaga na hora porque o erro é
  // derivado dos valores atuais a cada render (liveErrors abaixo).
  const [touched, setTouched] = useState<Partial<Record<CheckoutField, boolean>>>({});
  const [sending, setSending] = useState(false);
  const [hasSavedProfile, setHasSavedProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const brandStyle = useClientBrandStyle(brandColor);
  // Confirmações destrutivas (casca única, foco no "manter").
  const [pendingRemove, setPendingRemove] = useState<CartLine | null>(null);
  const [confirmClearProfile, setConfirmClearProfile] = useState(false);
  const keepItemRef = useRef<HTMLButtonElement>(null);
  const keepProfileRef = useRef<HTMLButtonElement>(null);
  const idempotencyRef = useRef<string>(crypto.randomUUID());
  const hydratedRef = useRef(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const modeSectionRef = useRef<HTMLDivElement>(null);
  const tableSelectRef = useRef<HTMLSelectElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const cepInputRef = useRef<HTMLInputElement>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const streetInputRef = useRef<HTMLInputElement>(null);
  const numberInputRef = useRef<HTMLInputElement>(null);
  const districtInputRef = useRef<HTMLInputElement>(null);
  const minimumWarnRef = useRef<HTMLParagraphElement>(null);
  // Espelho do endereço para a busca de CEP decidir sem closure velha,
  // e o último texto que a própria busca colocou no campo. Regra:
  // a busca só preenche se o campo estiver vazio ou igual a esse texto;
  // edição manual do cliente nunca é sobrescrita (shouldFillAddress).
  const addressValueRef = useRef("");
  const lastAutoAddressRef = useRef<string | null>(null);
  const lastSearchedCepRef = useRef("");
  const cepRequestRef = useRef(0);

  // Rascunho (por restaurante) vence; perfil salvo (global no aparelho)
  // pré-preenche o que estiver vazio. Voltar/recarregar não perde nada.
  useEffect(() => {
    try {
      const draft = parseCheckoutDraft(
        window.localStorage.getItem(checkoutDraftStorageKey(tenantSlug)),
      );
      const profile = parseCustomerProfile(window.localStorage.getItem(CUSTOMER_PROFILE_KEY));
      setHasSavedProfile(profile !== null);
      if (draft) {
        // Troca de modo preservada: rascunho manda (QR continua válido
        // se voltar para mesa; mesa manual restaura a escolhida).
        setFulfillment(draft.fulfillment);
        if (draft.tableId) setSelectedTableId(draft.tableId);
        setName(draft.name || profile?.name || "");
        setPhone(draft.phone ? formatPhoneBR(draft.phone) : profile ? formatPhoneBR(profile.phone) : "");
        setCep(draft.cep || profile?.cep || "");
        // CEP já completo do rascunho/perfil não dispara busca sozinho:
        // o endereço salvo já está aí; buscar de novo só se ele editar.
        lastSearchedCepRef.current = cepDigits(draft.cep || profile?.cep || "");
        setAddress(draft.address || profile?.address || "");
        addressValueRef.current = draft.address || profile?.address || "";
        setStreet(draft.street || profile?.street || "");
        setNumber(draft.number || profile?.number || "");
        setDistrict(draft.district || profile?.district || "");
        setComplement(draft.complement || profile?.complement || "");
        setCity(draft.city || profile?.city || "");
        setUf(draft.uf || profile?.uf || "");
        setReference(draft.reference || profile?.reference || "");
        setPayment(draft.payment);
        setNotes(draft.notes);
        if (draft.idempotencyKey) idempotencyRef.current = draft.idempotencyKey;
      } else if (profile) {
        setName(profile.name);
        setPhone(formatPhoneBR(profile.phone));
        setCep(profile.cep ?? "");
        lastSearchedCepRef.current = cepDigits(profile.cep ?? "");
        setAddress(profile.address);
        addressValueRef.current = profile.address;
        setStreet(profile.street ?? "");
        setNumber(profile.number ?? "");
        setDistrict(profile.district ?? "");
        setComplement(profile.complement ?? "");
        setCity(profile.city ?? "");
        setUf(profile.uf ?? "");
        setReference(profile.reference);
      }
    } catch {
      /* sem storage: checkout só em memória */
    }
    hydratedRef.current = true; // foco inicial é da casca (initialFocusRef)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSlug]);

  // Persiste o rascunho a cada digitação (após hidratar).
  useEffect(() => {
    if (!hydratedRef.current) return;
    const draft: CheckoutDraft = {
      fulfillment,
      tableId: selectedTableId,
      name,
      phone,
      cep,
      address,
      reference,
      street,
      number,
      district,
      complement,
      city,
      uf,
      payment,
      notes,
      idempotencyKey: idempotencyRef.current,
    };
    try {
      window.localStorage.setItem(checkoutDraftStorageKey(tenantSlug), JSON.stringify(draft));
    } catch {
      /* sem storage */
    }
  }, [tenantSlug, fulfillment, selectedTableId, name, phone, cep, address, reference, street, number, district, complement, city, uf, payment, notes]);

  // Prévia da zona (0026): mesma regra pura do servidor. Taxa/mínimo/
  // tempo exibidos são previsão; o servidor recalcula ao receber.
  const origin =
    settings.originLatitude !== null && settings.originLongitude !== null
      ? { latitude: settings.originLatitude, longitude: settings.originLongitude }
      : null;
  const zoneResolution =
    fulfillment === "delivery"
      ? resolveDeliveryZone(
          deliveryZones.map((z) =>
            zoneFromRow({
              id: z.id,
              name: z.name,
              neighborhoods: z.neighborhoods,
              radius_km: z.radius_km,
              fee_cents: z.fee_cents,
              min_order_cents: z.min_order_cents,
              eta_minutes: z.eta_minutes,
              sort_order: z.sort_order,
            }),
          ),
          {
            district: district || null,
            destination,
            origin,
            fallback: settings.deliveryFallback,
            defaultFeeCents: settings.deliveryFeeCents,
            defaultMinOrderCents: settings.minOrderCents,
            defaultEtaMinutes: settings.etaMinutes,
          },
        )
      : null;
  const zoneBlocked = zoneResolution?.status === "blocked";
  const fee =
    fulfillment === "delivery" && zoneResolution && zoneResolution.status !== "blocked"
      ? zoneResolution.feeCents
      : 0;
  const discountCents =
    couponApplied && couponApplied.subtotalCents === subtotalCents ? couponApplied.discountCents : 0;
  const total = subtotalCents - discountCents + fee;
  const effectiveMinCents =
    fulfillment === "delivery" && zoneResolution && zoneResolution.status !== "blocked"
      ? Math.max(settings.minOrderCents, zoneResolution.minOrderCents)
      : settings.minOrderCents;
  const belowMinimum = effectiveMinCents > 0 && subtotalCents < effectiveMinCents;
  const missingForMinimum = belowMinimum ? effectiveMinCents - subtotalCents : 0;
  const effectiveEta =
    fulfillment === "delivery" && zoneResolution && zoneResolution.status !== "blocked"
      ? zoneResolution.etaMinutes
      : settings.etaMinutes;

  // Validacao ao vivo: mesma regra pura dos testes. O que falta para
  // enviar fica visível junto do botão desde a abertura (sem pintar
  // campo de vermelho antes de tocar); o erro junto do campo só
  // aparece após onBlur/tentativa e some assim que corrigir.
  const liveErrors = validateCheckoutFields({
    fulfillment,
    name,
    phone,
    cep,
    address,
    street,
    number,
    district,
    // Mesa do rascunho que não existe mais na lista não conta como escolhida.
    tableChosen: hasQrTable || tables.some((t) => t.id === selectedTableId),
  });
  const missingLabels = checkoutMissingLabels(liveErrors);
  const fieldError = (field: CheckoutField) => (touched[field] ? liveErrors[field] : undefined);

  function markTouched(field: CheckoutField) {
    setTouched((t) => (t[field] ? t : { ...t, [field]: true }));
  }

  /** Rola até o campo e foca nele (primeiro problema da tentativa). */
  function focusField(field: CheckoutField) {
    const el =
      field === "table"
        ? (tableSelectRef.current ?? modeSectionRef.current)
        : field === "name"
          ? nameInputRef.current
          : field === "phone"
            ? phoneInputRef.current
            : field === "cep"
              ? cepInputRef.current
              : field === "street"
                ? streetInputRef.current
                : field === "number"
                  ? numberInputRef.current
                  : field === "district"
                    ? districtInputRef.current
                    : addressInputRef.current;
    window.setTimeout(() => {
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
    }, 0);
  }

  async function applyCoupon() {
    const code = couponInput.trim();
    if (!code || couponApplying) return;
    setCouponApplying(true);
    setCouponMessage(null);
    try {
      const res = await fetch("/api/coupons/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tenantSlug,
          code,
          subtotalCents,
          customerName: name.trim() || null,
          customerPhone: phone.trim() || null,
        }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { ok?: boolean; code?: string; discountCents?: number; error?: string }
        | null;
      if (!res.ok || !payload?.ok) {
        setCouponApplied(null);
        setCouponMessage({ tone: "error", text: payload?.error ?? "Não foi possível validar o cupom agora." });
        return;
      }
      setCouponApplied({
        code: payload.code ?? code.toUpperCase(),
        discountCents: payload.discountCents ?? 0,
        subtotalCents,
      });
      setCouponMessage({
        tone: "success",
        text: `Cupom ${payload.code ?? code.toUpperCase()} aplicado: -${formatBRL(payload.discountCents ?? 0)}.`,
      });
    } catch {
      setCouponMessage({ tone: "error", text: "Não foi possível validar o cupom agora. Tente de novo." });
    } finally {
      setCouponApplying(false);
    }
  }

  function clearSavedProfile() {
    try {
      window.localStorage.removeItem(CUSTOMER_PROFILE_KEY);
    } catch {
      /* sem storage */
    }
    setHasSavedProfile(false);
    setProfileNotice("Dados salvos apagados deste aparelho. O que está digitado agora continua aqui.");
  }

  // CEP (ViaCEP): ao completar 8 dígitos busca e compõe o endereço
  // existente, deixando o cursor no lugar do número. Qualquer falha
  // só mostra mensagem — preenchimento manual sempre possível e o
  // pedido nunca trava por causa do CEP.
  async function searchCep(digits: string) {
    const request = ++cepRequestRef.current;
    setCepSearching(true);
    setCepMessage({ tone: "info", text: "Buscando endereço pelo CEP…" });
    const result = await fetchCep(digits);
    if (request !== cepRequestRef.current) return; // resposta velha: ignora
    setCepSearching(false);
    if (result.status === "found") {
      // Campos estruturados (0026): preenche o que estiver vazio;
      // texto manual do cliente nunca é sobrescrito.
      setStreet((v) => v || result.address.street);
      setDistrict((v) => v || result.address.district);
      setCity((v) => v || result.address.city);
      setUf((v) => v || result.address.uf);
      // Coordenada p/ mapa/raio: BrasilAPI; Geoapify só com chave.
      void geocodeAddress(
        { cep: digits, street: result.address.street, number: null, district: result.address.district, complement: null, city: result.address.city, uf: result.address.uf },
        { geoapifyKey: process.env.NEXT_PUBLIC_GEOAPIFY_KEY ?? null },
      ).then((geo) => {
        if (geo && request === cepRequestRef.current) setDestination(geo.point);
      });
      const composed = composeAddress(result.address);
      if (shouldFillAddress(addressValueRef.current, lastAutoAddressRef.current)) {
        lastAutoAddressRef.current = composed;
        addressValueRef.current = composed;
        setAddress(composed);
        setCepMessage({
          tone: "success",
          text: "Endereço encontrado! Confira e complete o número da casa/prédio.",
        });
        // Cursor direto no lugar do número ("Rua X, nº |, Bairro...").
        window.setTimeout(() => numberInputRef.current?.focus(), 0);
      } else {
        // Cliente já digitou/editou o endereço: texto dele vence.
        setCepMessage({
          tone: "success",
          text: `CEP encontrado: ${composed.replace(", nº ,", ",")}. Mantivemos o endereço que você já digitou.`,
        });
      }
    } else if (result.status === "not-found") {
      setCepMessage({
        tone: "error",
        text: "CEP não encontrado. Confira os dígitos ou preencha o endereço manualmente abaixo.",
      });
    } else if (result.status === "timeout") {
      setCepMessage({
        tone: "error",
        text: "A busca do CEP demorou demais. Preencha o endereço manualmente abaixo — dá para pedir do mesmo jeito.",
      });
    } else {
      setCepMessage({
        tone: "error",
        text: "Não foi possível buscar o CEP agora. Preencha o endereço manualmente abaixo — dá para pedir do mesmo jeito.",
      });
    }
  }

  function onCepChange(value: string) {
    const masked = formatCep(value);
    setCep(masked);
    const digits = cepDigits(masked);
    if (!isValidCep(masked)) {
      // Incompleto não busca; limpa estado para buscar ao completar.
      cepRequestRef.current += 1;
      setCepSearching(false);
      setCepMessage(null);
      lastSearchedCepRef.current = "";
      return;
    }
    if (digits === lastSearchedCepRef.current) return;
    lastSearchedCepRef.current = digits;
    void searchCep(digits);
  }


  async function submit() {
    setError(null);
    // Tentativa de envio revela todos os erros junto dos campos e
    // leva o cliente ao primeiro problema (ordem da tela). CEP
    // incompleto avisa mas não bloqueia (endereço manual vale).
    setTouched({ table: true, name: true, phone: true, cep: true, address: true, street: true, number: true, district: true });
    if (Object.keys(checkoutBlockingErrors(liveErrors)).length > 0) {
      const first = firstCheckoutErrorField(liveErrors);
      if (first) focusField(first);
      return;
    }
    if (zoneBlocked && zoneResolution?.status === "blocked") {
      setError(zoneResolution.message);
      return;
    }
    if (belowMinimum) {
      window.setTimeout(() => {
        minimumWarnRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        minimumWarnRef.current?.focus({ preventScroll: true });
      }, 0);
      return;
    }
    if (!settings.accepting) return;
    setSending(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tenantSlug,
          fulfillment,
          qrToken: fulfillment === "table" && hasQrTable ? qrToken : null,
          tableId: fulfillment === "table" && !hasQrTable ? selectedTableId || null : null,
          customerName: name.trim() || null,
          customerPhone: phone.trim() || null,
          deliveryAddress:
            fulfillment === "delivery"
              ? composeStructuredAddress({
                  cep: cep.trim() || null,
                  street: street.trim() || null,
                  number: number.trim() || null,
                  district: district.trim() || null,
                  complement: complement.trim() || null,
                  city: city.trim() || null,
                  uf: uf.trim() || null,
                }) || address.trim()
              : null,
          addressReference: fulfillment === "delivery" ? reference.trim() || null : null,
          deliveryCep: fulfillment === "delivery" ? cep.trim() || null : null,
          deliveryStreet: fulfillment === "delivery" ? street.trim() || null : null,
          deliveryNumber: fulfillment === "delivery" ? number.trim() || null : null,
          deliveryDistrict: fulfillment === "delivery" ? district.trim() || null : null,
          deliveryComplement: fulfillment === "delivery" ? complement.trim() || null : null,
          deliveryCity: fulfillment === "delivery" ? city.trim() || null : null,
          deliveryUf: fulfillment === "delivery" ? uf.trim() || null : null,
          paymentMethod: payment,
          couponCode: discountCents > 0 && couponApplied ? couponApplied.code : null,
          notes: notes.trim() || null,
          idempotencyKey: idempotencyRef.current,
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
        setError(payload?.error ?? "Não foi possível enviar o pedido. Tente de novo.");
        return;
      }
      // Pedido feito: salva perfil no aparelho e limpa o rascunho.
      try {
        if (name.trim() || phone.trim() || cep.trim() || address.trim()) {
          window.localStorage.setItem(
            CUSTOMER_PROFILE_KEY,
            serializeCustomerProfile({ name, phone, cep, address, reference, street, number, district, complement, city, uf }),
          );
        }
        window.localStorage.removeItem(checkoutDraftStorageKey(tenantSlug));
      } catch {
        /* sem storage */
      }
      // Conta opcional do cliente: guarda o perfil para o próximo
      // checkout. Convidado não grava nada no servidor além do pedido.
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          await supabase.from("customer_profiles").upsert(
            { user_id: user.id, name: name || null, phone: phone || null, address: address || null, reference: reference || null },
            { onConflict: "user_id" },
          );
        }
      } catch {
        /* perfil é conveniência; pedido já foi feito */
      }
      // Confirmação sonora curta (respeita o mudo persistido do aparelho).
      playUiSound("success");
      onPlaced(payload.publicToken);
    } catch {
      setError("Sem conexão para enviar o pedido. Confira a internet e tente de novo.");
    } finally {
      setSending(false);
    }
  }

  const inputClass = "kg-input mt-1 min-w-0 font-normal";
  const inputErrorClass = "kg-input mt-1 min-w-0 border-[var(--kg-danger)] font-normal focus:border-[var(--kg-danger)] focus:ring-2 focus:ring-[var(--kg-danger)]";
  const manualTable = tables.find((t) => t.id === selectedTableId) ?? null;
  const modeLabel =
    fulfillment === "table"
      ? hasQrTable
        ? `Mesa ${tableNumber} — pedido para esta mesa (QR)`
        : manualTable
          ? `Mesa ${manualTable.number} — escolhida por você, o restaurante confere`
          : "Mesa — escolha a sua mesa abaixo"
      : fulfillment === "delivery"
        ? "Delivery — entrega no seu endereço"
        : "Retirada no balcão";

  const checkoutSteps = ["Itens", "Receber", "Pagamento"];
  return (
    <Dialog
      onClose={onClose}
      label="Seu pedido"
      initialFocusRef={closeButtonRef}
      panelClassName="max-h-[94dvh] w-full min-w-0 max-w-lg overflow-y-auto overscroll-contain rounded-t-[20px] bg-[var(--kg-bg)] px-4 pt-4 text-[var(--kg-text)] shadow-[var(--kg-shadow-lg)] sm:rounded-[4px_20px_20px_20px] sm:px-5 sm:pt-5"
    >
      <div style={brandStyle}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--client-accent,var(--kg-on-primary-soft))]">
              Finalizar pedido
            </p>
            <h3 className="mt-0.5 break-words text-2xl font-extrabold leading-tight tracking-tight sm:mt-1 sm:text-[26px]">Seu pedido{fulfillment === "table" && (hasQrTable || manualTable) ? ` · Mesa ${hasQrTable ? tableNumber : manualTable?.number}` : ""}</h3>
          </div>
          <button
            type="button"
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Voltar ao cardápio"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-base font-bold text-[var(--kg-text)] transition hover:bg-[var(--kg-surface-2)] active:scale-95"
          >
            ✕
          </button>
        </div>

        {/* Progresso do checkout (indicador visual das seções abaixo) */}
        <ol className="mt-3 flex items-center gap-1.5" aria-label="Etapas do pedido">
          {checkoutSteps.map((step, i) => (
            <li key={step} className="flex flex-1 items-center gap-1.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[10px] bg-[var(--client-primary,var(--kg-primary))] text-xs font-black text-[var(--client-on-primary,var(--kg-on-primary))]" aria-hidden="true">
                {i + 1}
              </span>
              <span className="whitespace-nowrap text-sm font-bold text-[var(--kg-text)]">{step}</span>
              {i < checkoutSteps.length - 1 && <span className="h-px min-w-2 flex-1 bg-[var(--kg-border)]" aria-hidden="true" />}
            </li>
          ))}
        </ol>

        <p className="mt-3 break-words rounded-2xl bg-[var(--kg-text)] px-4 py-2.5 text-center text-base font-bold text-[var(--kg-bg)]" role="status">
          {modeLabel}
        </p>
        {lines.length === 0 && (
          <button
            type="button"
            onClick={onClose}
            className="mt-3 min-h-11 w-full rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-4 py-2.5 text-base font-bold text-[var(--kg-text)] transition-transform active:scale-[0.99]"
          >
            ← Continuar comprando — voltar ao cardápio
          </button>
        )}
        <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-sm text-[var(--kg-muted)]">
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current text-[var(--kg-on-primary-soft)]" aria-hidden="true">
            <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z" />
          </svg>
          Carrinho e dados ficam salvos neste aparelho.
        </p>

        {lines.length === 0 ? (
          <div className="kg-empty kg-rise mt-5 mb-6">
            <p className="font-bold text-[var(--kg-text)]">Carrinho vazio</p>
            <p className="mt-1">Adicione itens do cardápio para montar seu pedido.</p>
          </div>
        ) : (
          <>
            <p className="mt-4 flex items-center gap-2 text-base font-extrabold tracking-tight text-[var(--kg-text)]">
              <span className="flex h-6 w-6 items-center justify-center rounded-[10px] bg-[var(--client-primary,var(--kg-primary))] text-xs font-black text-[var(--client-on-primary,var(--kg-on-primary))]" aria-hidden="true">1</span>
              Seus itens
            </p>
            <ul className="mt-3 flex flex-col gap-3">
              {lines.map((line) => (
                <li key={line.key} className="rounded-[4px_16px_16px_16px] border border-[var(--kg-border)] bg-[var(--kg-surface)] p-3.5 shadow-[var(--kg-shadow)]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-base font-semibold leading-snug text-[var(--kg-text)]">{line.name}</p>
                      {line.addons.map((a) => (
                        <p key={a.id} className="break-words text-sm text-[var(--kg-muted)]">
                          + {a.name}
                          {a.priceCents > 0 ? ` (${formatBRL(a.priceCents)})` : ""}
                        </p>
                      ))}
                      {line.note && <p className="break-words text-sm italic text-[var(--kg-muted)]">Obs.: {line.note}</p>}
                    </div>
                    <p className="shrink-0 text-base font-extrabold tabular-nums text-[var(--kg-text)]">{formatBRL(lineTotalCents(line))}</p>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button type="button" onClick={() => (line.quantity <= 1 ? setPendingRemove(line) : onSetQuantity(line.key, line.quantity - 1))} className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-lg font-bold text-[var(--kg-text)] transition hover:bg-[var(--kg-surface-2)] active:scale-95" aria-label="Diminuir">
                      −
                    </button>
                    <span className="w-7 text-center text-base font-extrabold tabular-nums">{line.quantity}</span>
                    <button type="button" onClick={() => onSetQuantity(line.key, Math.min(50, line.quantity + 1))} className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-lg font-bold text-[var(--kg-text)] transition hover:bg-[var(--kg-surface-2)] active:scale-95" aria-label="Aumentar">
                      +
                    </button>
                    <button type="button" onClick={() => setPendingRemove(line)} className="ml-auto min-h-11 rounded-[10px] px-2 text-sm font-semibold text-[var(--kg-danger)] underline underline-offset-2 transition-colors hover:bg-[var(--kg-status-late-bg)] active:scale-[0.98]">
                      Remover
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div ref={modeSectionRef} tabIndex={-1} className="mt-4 rounded-[4px_16px_16px_16px] border border-[var(--kg-border)] bg-[var(--kg-surface)] p-4 shadow-[var(--kg-shadow)] focus:outline-none">
              <p className="flex items-center gap-2 text-base font-extrabold tracking-tight text-[var(--kg-text)]">
                <span className="flex h-6 w-6 items-center justify-center rounded-[10px] bg-[var(--client-primary,var(--kg-primary))] text-xs font-black text-[var(--client-on-primary,var(--kg-on-primary))]" aria-hidden="true">2</span>
                Como quer receber?
              </p>
              <p className="mt-1 text-sm text-[var(--kg-muted)]">Pode trocar sem perder o carrinho nem os dados digitados.</p>
              <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Como quer receber">
                {(
                  [
                    ["delivery", "Delivery"],
                    ["pickup", "Retirada"],
                    ["table", "Na mesa"],
                  ] as [Fulfillment, string][]
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={fulfillment === value}
                    onClick={() => {
                      setFulfillment(value);
                      setError(null);
                    }}
                    className={`min-h-12 min-w-0 break-words rounded-2xl border px-1 py-2.5 text-base font-bold transition-colors ${fulfillment === value ? "border-[var(--client-primary,var(--kg-primary))] bg-[var(--client-primary,var(--kg-primary))] text-[var(--client-on-primary,var(--kg-on-primary))] shadow-[var(--kg-shadow)]" : "border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-[var(--kg-text)] hover:border-[var(--kg-text)]"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {fulfillment === "table" && !hasQrTable && (
                <label className="mt-3 block text-base font-semibold text-[var(--kg-text)]">
                  Qual é a sua mesa?
                  {tables.length > 0 ? (
                    <select
                      ref={tableSelectRef}
                      value={selectedTableId}
                      onChange={(e) => {
                        setSelectedTableId(e.target.value);
                        setError(null);
                      }}
                      onBlur={() => markTouched("table")}
                      className={fieldError("table") ? inputErrorClass : inputClass}
                      aria-label="Escolher mesa"
                      aria-invalid={!!fieldError("table")}
                      aria-describedby={fieldError("table") ? "checkout-erro-table" : undefined}
                    >
                      <option value="">Escolher mesa...</option>
                      {tables.map((table) => (
                        <option key={table.id} value={table.id}>
                          Mesa {table.number}
                          {table.label
                            ? ` — ${table.label}`
                            : table.area_name
                              ? ` — ${table.area_name}`
                              : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="mt-1 block rounded-xl border border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] px-3 py-2.5 text-sm font-normal text-[var(--kg-status-new-fg)]">
                      A escolha manual de mesa não está disponível agora. Escaneie o QR Code da sua mesa ou
                      peça por delivery/retirada.
                    </span>
                  )}
                  {fieldError("table") && (
                    <span id="checkout-erro-table" className="mt-1 block text-sm font-semibold text-[var(--kg-danger)]">
                      {fieldError("table")}
                    </span>
                  )}
                  <span className="mt-1 block text-sm font-normal text-[var(--kg-muted)]">
                    Começou em casa e veio para o restaurante? Seu carrinho e seus dados continuam aqui; a
                    taxa de entrega sai do total. O restaurante confere a mesa ao receber.
                  </span>
                </label>
              )}
              {fulfillment === "table" && hasQrTable && (
                <p className="mt-2 text-sm text-[var(--kg-muted)]">
                  Mesa {tableNumber} pelo QR Code. Se mudar de ideia, troque para delivery/retirada sem
                  perder o carrinho.
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-col gap-3 rounded-[4px_16px_16px_16px] border border-[var(--kg-border)] bg-[var(--kg-surface)] p-4 shadow-[var(--kg-shadow)]">
              <p className="flex items-center gap-2 text-base font-extrabold tracking-tight text-[var(--kg-text)]">
                <span className="flex h-6 w-6 items-center justify-center rounded-[10px] bg-[var(--client-primary,var(--kg-primary))] text-xs font-black text-[var(--client-on-primary,var(--kg-on-primary))]" aria-hidden="true">3</span>
                Seus dados e pagamento
              </p>
              <label className="text-base font-semibold text-[var(--kg-text)]">
                Seu nome{fulfillment === "table" ? " (opcional)" : ""}
                <input
                  ref={nameInputRef}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => markTouched("name")}
                  maxLength={80}
                  className={fieldError("name") ? inputErrorClass : inputClass}
                  autoComplete="name"
                  aria-invalid={!!fieldError("name")}
                  aria-describedby={fieldError("name") ? "checkout-erro-name" : undefined}
                />
                {fieldError("name") && (
                  <span id="checkout-erro-name" className="mt-1 block text-sm font-semibold text-[var(--kg-danger)]">{fieldError("name")}</span>
                )}
              </label>
              {fulfillment !== "table" && (
                <label className="text-base font-semibold text-[var(--kg-text)]">
                  Telefone / WhatsApp{fulfillment === "pickup" ? " (opcional)" : ""}
                  <input
                    ref={phoneInputRef}
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                    onBlur={() => markTouched("phone")}
                    maxLength={20}
                    className={fieldError("phone") ? inputErrorClass : inputClass}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="(47) 99999-1234"
                    aria-invalid={!!fieldError("phone")}
                    aria-describedby={fieldError("phone") ? "checkout-erro-phone" : undefined}
                  />
                  {fieldError("phone") && (
                    <span id="checkout-erro-phone" className="mt-1 block text-sm font-semibold text-[var(--kg-danger)]">{fieldError("phone")}</span>
                  )}
                </label>
              )}
              {fulfillment === "delivery" && (
                <>
                  {/* CEP incompleto avisa junto do campo (validacao em
                      customer.ts), mas não trava: endereço manual vale. */}
                  <label className="text-base font-semibold text-[var(--kg-text)]">
                    CEP
                    <input
                      ref={cepInputRef}
                      value={cep}
                      onChange={(e) => onCepChange(e.target.value)}
                      onBlur={() => markTouched("cep")}
                      maxLength={9}
                      className={fieldError("cep") ? inputErrorClass : inputClass}
                      inputMode="numeric"
                      autoComplete="postal-code"
                      placeholder="00000-000"
                      aria-invalid={!!fieldError("cep")}
                      aria-describedby={fieldError("cep") ? "cep-ajuda checkout-erro-cep" : "cep-ajuda"}
                    />
                    {fieldError("cep") && (
                      <span id="checkout-erro-cep" className="mt-1 block text-sm font-semibold text-[var(--kg-danger)]">{fieldError("cep")}</span>
                    )}
                    <span id="cep-ajuda" className="mt-1 block text-sm font-normal text-[var(--kg-muted)]" role="status" aria-live="polite">
                      {cepMessage ? (
                        <span
                          className={
                            cepMessage.tone === "success"
                              ? "font-semibold text-[var(--client-accent,var(--kg-on-primary-soft))]"
                              : cepMessage.tone === "error"
                                ? "font-semibold text-[var(--kg-danger)]"
                                : "text-[var(--kg-muted)]"
                          }
                        >
                          {cepSearching && (
                            <span className="mr-1.5 inline-block h-3.5 w-3.5 animate-spin rounded-[10px] border-2 border-[var(--kg-border-strong)] border-t-[var(--kg-text)] align-[-2px]" aria-hidden="true" />
                          )}
                          {cepMessage.text}
                        </span>
                      ) : (
                        "Digite o CEP para preencher rua, bairro e cidade automaticamente — ou preencha o endereço direto."
                      )}
                    </span>
                  </label>
                  <div className="grid grid-cols-[1fr_7rem] gap-3">
                    <label className="text-base font-semibold text-[var(--kg-text)]">
                      Rua / avenida
                      <input
                        ref={streetInputRef}
                        value={street}
                        onChange={(e) => setStreet(e.target.value)}
                        onBlur={() => markTouched("street")}
                        maxLength={160}
                        className={fieldError("street") ? inputErrorClass : inputClass}
                        placeholder="Rua das Flores"
                        autoComplete="address-line1"
                        aria-invalid={!!fieldError("street")}
                        aria-describedby={fieldError("street") ? "checkout-erro-street" : undefined}
                      />
                      {fieldError("street") && (
                        <span id="checkout-erro-street" className="mt-1 block text-sm font-semibold text-[var(--kg-danger)]">{fieldError("street")}</span>
                      )}
                    </label>
                    <label className="text-base font-semibold text-[var(--kg-text)]">
                      Número
                      <input
                        ref={numberInputRef}
                        value={number}
                        onChange={(e) => setNumber(e.target.value)}
                        onBlur={() => markTouched("number")}
                        maxLength={20}
                        className={fieldError("number") ? inputErrorClass : inputClass}
                        placeholder="123"
                        autoComplete="address-line2"
                        aria-invalid={!!fieldError("number")}
                        aria-describedby={fieldError("number") ? "checkout-erro-number" : undefined}
                      />
                      {fieldError("number") && (
                        <span id="checkout-erro-number" className="mt-1 block text-sm font-semibold text-[var(--kg-danger)]">{fieldError("number")}</span>
                      )}
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-base font-semibold text-[var(--kg-text)]">
                      Bairro
                      <input
                        ref={districtInputRef}
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        onBlur={() => markTouched("district")}
                        maxLength={80}
                        className={fieldError("district") ? inputErrorClass : inputClass}
                        placeholder="Centro"
                        aria-invalid={!!fieldError("district")}
                        aria-describedby={fieldError("district") ? "checkout-erro-district" : undefined}
                      />
                      {fieldError("district") && (
                        <span id="checkout-erro-district" className="mt-1 block text-sm font-semibold text-[var(--kg-danger)]">{fieldError("district")}</span>
                      )}
                    </label>
                    <label className="text-base font-semibold text-[var(--kg-text)]">
                      Complemento (opcional)
                      <input value={complement} onChange={(e) => setComplement(e.target.value)} maxLength={120} className={inputClass} placeholder="Apto, bloco, casa" />
                    </label>
                  </div>
                  <div className="grid grid-cols-[1fr_5rem] gap-3">
                    <label className="text-base font-semibold text-[var(--kg-text)]">
                      Cidade
                      <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} className={inputClass} autoComplete="address-level2" />
                    </label>
                    <label className="text-base font-semibold text-[var(--kg-text)]">
                      UF
                      <input value={uf} onChange={(e) => setUf(e.target.value.toUpperCase().slice(0, 2))} maxLength={2} className={inputClass} autoComplete="address-level1" />
                    </label>
                  </div>
                  {zoneResolution && district.trim() && (
                    zoneResolution.status === "blocked" ? (
                      <p className="kg-alert-warn" role="status">{zoneResolution.message}</p>
                    ) : (
                      <p className="rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-bg)] px-4 py-3 text-base text-[var(--kg-text)]" role="status">
                        {zoneResolution.status === "zone" ? (
                          <>
                            Zona <strong>{zoneResolution.zone.name}</strong> · taxa{" "}
                            <strong>{zoneResolution.feeCents > 0 ? formatBRL(zoneResolution.feeCents) : "grátis"}</strong>
                            {zoneResolution.etaMinutes ? <> · tempo estimado <strong>{zoneResolution.etaMinutes} min</strong></> : null}
                            {zoneResolution.matchedBy === "radius" && zoneResolution.distanceKm !== null
                              ? <> · {zoneResolution.distanceKm.toFixed(1).replace(".", ",")} km em linha reta</>
                              : null}
                          </>
                        ) : (
                          <>
                            Taxa de entrega <strong>{zoneResolution.feeCents > 0 ? formatBRL(zoneResolution.feeCents) : "grátis"}</strong>
                            {zoneResolution.etaMinutes ? <> · tempo estimado <strong>{zoneResolution.etaMinutes} min</strong></> : null}
                          </>
                        )}
                      </p>
                    )
                  )}
                  {(origin || destination) && (
                    <DeliveryMap
                      origin={origin}
                      destination={destination}
                      label="Mapa do endereço de entrega"
                      heightClassName="h-44"
                    />
                  )}
                  {!process.env.NEXT_PUBLIC_GEOAPIFY_KEY && (
                    <p className="text-sm text-[var(--kg-muted)]">
                      Sem chave de geocoding configurada: a zona é definida pelo bairro e o mapa
                      aparece quando o CEP tem coordenada.
                    </p>
                  )}
                  <label className="text-base font-semibold text-[var(--kg-text)]">
                    Referência (opcional)
                    <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200} className={inputClass} />
                  </label>
                </>
              )}
              {(hasSavedProfile || profileNotice) && (
                <p className="text-sm text-[var(--kg-muted)]">
                  {profileNotice ??
                    "Nome, telefone, CEP e endereço ficam salvos só neste aparelho para o próximo pedido."}{" "}
                  {hasSavedProfile && (
                    <button type="button" onClick={() => setConfirmClearProfile(true)} className="inline-flex min-h-11 items-center rounded-[10px] px-1 font-semibold text-[var(--kg-danger)] underline underline-offset-2 transition-colors hover:bg-[var(--kg-status-late-bg)]">
                      Apagar meus dados salvos
                    </button>
                  )}
                </p>
              )}
              <label className="text-base font-semibold text-[var(--kg-text)]">
                Observação do pedido (opcional)
                <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={inputClass} />
              </label>
              <fieldset>
                <legend className="text-base font-semibold text-[var(--kg-text)]">Pagamento — direto com o restaurante</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      aria-pressed={payment === method}
                      onClick={() => setPayment(method)}
                      className={`min-h-11 min-w-0 flex-1 basis-24 rounded-[10px] border px-3 py-2 text-base font-bold transition-colors ${payment === method ? "border-[var(--client-primary,var(--kg-primary))] bg-[var(--client-primary,var(--kg-primary))] text-[var(--client-on-primary,var(--kg-on-primary))] shadow-[var(--kg-shadow)]" : "border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-[var(--kg-text)] hover:border-[var(--kg-text)]"}`}
                    >
                      {PAYMENT_LABELS[method]}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm text-[var(--kg-muted)]">
                  Pagamento feito direto com o restaurante (na entrega, na retirada ou na mesa). Nenhuma cobrança online aqui.
                </p>
              </fieldset>
            </div>

            <div className="mt-4">
              <label htmlFor="coupon-code" className="text-base font-semibold text-[var(--kg-text)]">
                Cupom de desconto (opcional)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="coupon-code"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    setCouponApplied(null);
                    setCouponMessage(null);
                  }}
                  maxLength={40}
                  autoComplete="off"
                  placeholder="Ex.: BEMVINDO10"
                  className={`${inputClass} min-w-0 flex-1 uppercase`}
                />
                <button
                  type="button"
                  onClick={applyCoupon}
                  disabled={couponApplying || !couponInput.trim()}
                  className="min-h-11 shrink-0 rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-4 py-2 text-base font-bold text-[var(--kg-text)] transition-colors hover:border-[var(--kg-text)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {couponApplying ? "Validando…" : "Aplicar"}
                </button>
              </div>
              {couponMessage && (
                <p
                  role="status"
                  className={`mt-1.5 text-sm font-semibold ${couponMessage.tone === "success" ? "text-[var(--kg-on-primary-soft)]" : "text-[var(--kg-danger)]"}`}
                >
                  {couponMessage.text}
                </p>
              )}
              {couponApplied && couponApplied.subtotalCents !== subtotalCents && (
                <p role="status" className="mt-1.5 text-sm font-semibold text-[var(--kg-danger)]">
                  O carrinho mudou — toque em Aplicar de novo para recalcular o cupom.
                </p>
              )}
            </div>

            <dl className="kg-comanda mt-4 rounded-[4px_16px_16px_16px] border border-[var(--kg-border)] bg-[var(--kg-surface)] p-4 text-base text-[var(--kg-text)] shadow-[var(--kg-shadow)]">
              <div className="flex justify-between gap-3 [&>dd]:shrink-0 [&>dd]:tabular-nums">
                <dt>Subtotal</dt>
                <dd>{formatBRL(subtotalCents)}</dd>
              </div>
              {discountCents > 0 && couponApplied && (
                <div className="flex justify-between gap-3 font-semibold text-[var(--kg-on-primary-soft)] [&>dd]:shrink-0 [&>dd]:tabular-nums">
                  <dt>Cupom {couponApplied.code}</dt>
                  <dd>-{formatBRL(discountCents)}</dd>
                </div>
              )}
              {fulfillment === "delivery" && (
                <div className="flex justify-between gap-3 [&>dd]:shrink-0 [&>dd]:tabular-nums">
                  <dt>Taxa de entrega</dt>
                  <dd>{fee > 0 ? formatBRL(fee) : "Grátis"}</dd>
                </div>
              )}
              {effectiveMinCents > 0 && (
                <div className="flex justify-between gap-3 text-[var(--kg-muted)] [&>dd]:shrink-0 [&>dd]:tabular-nums">
                  <dt>Pedido mínimo{fulfillment === "delivery" && zoneResolution?.status === "zone" ? ` (${zoneResolution.zone.name})` : ""}</dt>
                  <dd>{formatBRL(effectiveMinCents)}</dd>
                </div>
              )}
              {effectiveEta && (
                <div className="flex justify-between gap-3 text-[var(--kg-muted)] [&>dd]:shrink-0 [&>dd]:tabular-nums">
                  <dt>Tempo estimado</dt>
                  <dd>{effectiveEta} min</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-3 border-t border-[var(--kg-border)] pt-2.5 text-xl font-extrabold text-[var(--kg-text)]">
                <dt>Total</dt>
                <dd className="shrink-0 tabular-nums text-[var(--kg-text)]">{formatBRL(total)}</dd>
              </div>
              <p className="flex items-center gap-1.5 pt-1 text-sm text-[var(--kg-muted)]"><span className="kg-marker" aria-hidden="true" />Valores confirmados pelo restaurante ao receber o pedido. Sem cobrança online aqui.</p>
            </dl>

            {belowMinimum && (
              <p ref={minimumWarnRef} tabIndex={-1} className="kg-alert-warn mt-3 focus:outline-none" role="status">
                Faltam {formatBRL(missingForMinimum)} para o pedido mínimo de {formatBRL(effectiveMinCents)}.
                Toque em &ldquo;Continuar comprando&rdquo; para adicionar itens sem perder seus dados.
              </p>
            )}
            {error && (
              <p className="kg-alert-error mt-3" role="alert">
                {error}
              </p>
            )}

            <div className="sticky bottom-0 -mx-4 mt-5 border-t-2 border-dashed border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_28px_-20px_rgba(0,0,0,0.45)] sm:-mx-5 sm:px-5">
              <button
                type="button"
                disabled={sending || !settings.accepting}
                onClick={submit}
                aria-describedby={
                  settings.accepting && (missingLabels.length > 0 || belowMinimum)
                    ? "checkout-falta"
                    : undefined
                }
                className="flex min-h-[3.75rem] w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--client-primary,var(--kg-primary))] px-4 py-3.5 text-base font-extrabold tabular-nums text-[var(--client-on-primary,var(--kg-on-primary))] shadow-[0_16px_32px_-14px_rgba(0,0,0,0.55)] transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {sending ? (
                  <>
                    <span className="h-5 w-5 shrink-0 animate-spin rounded-[10px] border-2 border-[var(--client-on-primary,var(--kg-on-primary))] border-t-transparent" aria-hidden="true" />
                    Enviando pedido…
                  </>
                ) : !settings.accepting ? (
                  "Restaurante não está aceitando pedidos"
                ) : belowMinimum && missingLabels.length === 0 ? (
                  `Faltam ${formatBRL(missingForMinimum)} para o pedido mínimo`
                ) : (
                  `Enviar pedido (${FULFILLMENT_LABELS[fulfillment]}) · ${formatBRL(total)}`
                )}
              </button>
              {settings.accepting && (missingLabels.length > 0 || belowMinimum) && (
                <p id="checkout-falta" className="mt-2 text-center text-sm font-semibold text-[var(--kg-danger)]" aria-live="polite">
                  {missingLabels.length > 0 &&
                    `Para enviar, falta: ${joinMissing(missingLabels)}. Toque em enviar para ir direto ao campo.`}
                  {missingLabels.length > 0 && belowMinimum ? " " : ""}
                  {belowMinimum &&
                    `Faltam ${formatBRL(missingForMinimum)} para o pedido mínimo de ${formatBRL(settings.minOrderCents)}.`}
                </p>
              )}
              <button
                type="button"
                onClick={onClose}
                className="mt-2 min-h-11 w-full rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-4 py-3 text-base font-bold text-[var(--kg-text)]"
              >
                Continuar comprando
              </button>
            </div>
          </>
        )}
      </div>
      {pendingRemove && (
        <Dialog
          onClose={() => setPendingRemove(null)}
          labelledBy="remover-item-titulo"
          initialFocusRef={keepItemRef}
        >
          <h2 id="remover-item-titulo" className="kg-section-title">
            Remover este item?
          </h2>
          <p className="mt-2 break-words text-base leading-relaxed text-[var(--kg-muted)]">
            &ldquo;{pendingRemove.name}&rdquo; sai do seu pedido. Você pode adicionar de novo pelo
            cardápio.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              ref={keepItemRef}
              onClick={() => setPendingRemove(null)}
              className="min-h-12 w-full rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-4 py-3 text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)] active:scale-[0.99]"
            >
              Manter item
            </button>
            <button
              type="button"
              onClick={() => {
                onRemove(pendingRemove.key);
                setPendingRemove(null);
              }}
              className="min-h-12 w-full rounded-[10px] bg-[var(--kg-danger)] px-4 py-3 text-base font-extrabold text-[var(--kg-on-danger)] transition active:scale-[0.99]"
            >
              Sim, remover
            </button>
          </div>
        </Dialog>
      )}
      {confirmClearProfile && (
        <Dialog
          onClose={() => setConfirmClearProfile(false)}
          labelledBy="apagar-dados-titulo"
          initialFocusRef={keepProfileRef}
        >
          <h2 id="apagar-dados-titulo" className="kg-section-title">
            Apagar seus dados salvos?
          </h2>
          <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
            Nome, telefone, CEP e endereço salvos neste aparelho serão apagados. O que está digitado
            agora continua aqui.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              ref={keepProfileRef}
              onClick={() => setConfirmClearProfile(false)}
              className="min-h-12 w-full rounded-[10px] border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-4 py-3 text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)] active:scale-[0.99]"
            >
              Manter dados salvos
            </button>
            <button
              type="button"
              onClick={() => {
                clearSavedProfile();
                setConfirmClearProfile(false);
              }}
              className="min-h-12 w-full rounded-[10px] bg-[var(--kg-danger)] px-4 py-3 text-base font-extrabold text-[var(--kg-on-danger)] transition active:scale-[0.99]"
            >
              Sim, apagar
            </button>
          </div>
        </Dialog>
      )}
    </Dialog>
  );
}
