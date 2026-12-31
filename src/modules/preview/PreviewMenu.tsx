"use client";
/** Sprint 1 preview real - Cliente 4 passos (UX do piloto) sobre o
 * backend existente: cardapio real (MenuData), cupom /api/coupons/preview,
 * pedido POST /api/orders (servidor recalcula preco/zona/cupom).
 * Pix aqui e so forma registrada - QR/copia-e-cola e Sprint 4. */
import { useMemo, useRef, useState } from "react";
import { formatBRL } from "@/lib/format";
import type { MenuData, MenuProduct } from "@/modules/menu/types";
import { parseOrderSettings } from "@/modules/orders/pricing";
import { checkoutGate, checkoutTotals, PREVIEW_STEPS } from "./pilot";
import type { Fulfillment, PaymentMethod } from "@/modules/orders/types";

interface Line { product: MenuProduct; qty: number; addonIds: string[]; addonCents: number; addonNames: string[] }

export function PreviewMenu({ data, tableNumber, qrToken }: {
  data: MenuData; tableNumber: number | null; qrToken: string | null;
}) {
  const settings = useMemo(() => parseOrderSettings(data.settings?.menu_options), [data.settings]);
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const [cat, setCat] = useState("todos");
  const [lines, setLines] = useState<Record<string, Line>>({});
  const [sheet, setSheet] = useState<MenuProduct | null>(null);
  const [sheetAddons, setSheetAddons] = useState<string[]>([]);
  const [fulfillment, setFulfillment] = useState<Fulfillment | null>(
    tableNumber && qrToken ? "table" : null);
  const [tableId, setTableId] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [street, setStreet] = useState(""); const [number, setNumber] = useState("");
  const [district, setDistrict] = useState(""); const [complement, setComplement] = useState("");
  const [notes, setNotes] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("pix");
  const [changeFor, setChangeFor] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; discountCents: number; subtotalCents: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const idem = useRef(crypto.randomUUID());

  const lineList = Object.values(lines);
  const itemCount = lineList.reduce((n, l) => n + l.qty, 0);
  const subtotal = lineList.reduce((n, l) => n + l.qty * (l.product.price_cents + l.addonCents), 0);
  const zone = data.deliveryZones.find((z) => z.id === zoneId) ?? null;
  const fee = fulfillment === "delivery" ? (zone?.fee_cents ?? settings.deliveryFeeCents) : 0;
  const discount = coupon && coupon.subtotalCents === subtotal ? coupon.discountCents : 0;
  const { totalCents } = checkoutTotals({ subtotalCents: subtotal, feeCents: fee, discountCents: discount });
  const gate = checkoutGate(step, {
    itemCount, fulfillment,
    tableChosen: Boolean(tableNumber && qrToken) || Boolean(tableId),
    zoneChosen: Boolean(zone) || data.deliveryZones.length === 0,
    name, phone, street, number, district,
  });

  function setQty(p: MenuProduct, qty: number, addonIds: string[] = [], addonCents = 0, addonNames: string[] = []) {
    setLines((cur) => {
      const next = { ...cur };
      if (qty <= 0) delete next[p.id];
      else next[p.id] = { product: p, qty: Math.min(20, qty), addonIds, addonCents, addonNames };
      return next;
    });
  }
  function go(n: number) { setStep(n); setMaxStep((m) => Math.max(m, n)); setError(null); window.scrollTo({ top: 0 }); }

  async function applyCoupon() {
    setCouponMsg(null);
    const res = await fetch("/api/coupons/preview", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenantSlug: data.tenant.slug, code: couponInput.trim(),
        subtotalCents: subtotal, customerName: name.trim() || null, customerPhone: phone.trim() || null }) });
    const p = await res.json().catch(() => null);
    if (!res.ok || !p?.ok) { setCoupon(null); setCouponMsg(p?.error ?? "Não foi possível validar o cupom."); return; }
    setCoupon({ code: p.code, discountCents: p.discountCents ?? 0, subtotalCents: subtotal });
    setCouponMsg(`Cupom ${p.code} aplicado: -${formatBRL(p.discountCents ?? 0)}`);
  }

  async function submit() {
    if (!settings.accepting || gate || !fulfillment) { setError(gate); return; }
    setSending(true); setError(null);
    try {
      const res = await fetch("/api/orders", { method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tenantSlug: data.tenant.slug, fulfillment,
          qrToken: fulfillment === "table" && tableNumber ? qrToken : null,
          tableId: fulfillment === "table" && !tableNumber ? tableId || null : null,
          customerName: name.trim() || null, customerPhone: phone.trim() || null,
          deliveryAddress: fulfillment === "delivery" ? `${street}, ${number} - ${district}` : null,
          deliveryStreet: fulfillment === "delivery" ? street : null,
          deliveryNumber: fulfillment === "delivery" ? number : null,
          deliveryDistrict: fulfillment === "delivery" ? district : null,
          deliveryComplement: fulfillment === "delivery" ? complement || null : null,
          paymentMethod: payment,
          couponCode: discount > 0 && coupon ? coupon.code : null,
          notes: [notes.trim(), payment === "cash" && changeFor ? `Troco pra R$ ${changeFor}` : ""]
            .filter(Boolean).join(" · ") || null,
          idempotencyKey: idem.current,
          items: lineList.map((l) => ({ productId: l.product.id, quantity: l.qty, note: null, addonOptionIds: l.addonIds })),
        }) });
      const p = await res.json().catch(() => null);
      if (!res.ok || !p?.publicToken) { setError(p?.error ?? "Não foi possível enviar o pedido."); return; }
      window.location.href = `/pedido/${p.publicToken}`;
    } catch { setError("Sem conexão para enviar o pedido. Tente de novo."); }
    finally { setSending(false); }
  }

  const cats = [{ id: "todos", name: "Todos" }, ...data.categories];
  const visible = data.categories.filter((c) => cat === "todos" || c.id === cat);
  const address = typeof data.settings?.contacts?.address === "string" ? data.settings.contacts.address : null;

  return (
    <main className="pv-wrap">
      <header className="pv-store">
        {data.branding?.logo_url
          ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={data.branding.logo_url} alt="" className="pv-logo" />
          : <span className="pv-logo pv-logo-fallback" aria-hidden="true">{data.tenant.name.slice(0, 1)}</span>}
        <div><h1>{data.tenant.name}</h1>
          <p className={settings.accepting ? "pv-open" : "pv-closed"}>
            {settings.accepting ? "Aberta agora · aceitando pedidos" : "Pedidos pausados no momento"}</p></div>
        <span className="pv-seal">Preview Sprint 1</span>
      </header>

      <nav className="pv-steps" aria-label="Passos do pedido">
        {PREVIEW_STEPS.map((label, i) => (
          <button key={label} type="button" disabled={i + 1 > maxStep} onClick={() => go(i + 1)}
            className={step === i + 1 ? "pv-step now" : i + 1 < step ? "pv-step done" : "pv-step"}>
            Passo {i + 1}<strong>{i + 1 < step ? "✓ " : ""}{label}</strong>
          </button>))}
      </nav>

      <div className="pv-grid">
      <section className="pv-main">
        {step > 1 && <button type="button" className="pv-back" onClick={() => go(step - 1)}>‹ Voltar</button>}

        {step === 1 && <>
          <h2>O que você quer pedir?</h2>
          <div className="pv-cats">{cats.map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id}
              className={cat === c.id ? "pv-chip on" : "pv-chip"} onClick={() => setCat(c.id)}>{c.name}</button>))}
          </div>
          {visible.map((c) => <div key={c.id}><h3 className="pv-cat-title">{c.name}</h3>
            <div className="pv-dishes">{c.products.map((p) => {
              const qty = lines[p.id]?.qty ?? 0;
              const hasAddons = (data.addonsByProduct[p.id] ?? []).length > 0;
              return <article key={p.id} className={p.is_available ? "pv-dish" : "pv-dish out"}>
                {p.image_url
                  ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image_url} alt="" className="pv-dish-img" />
                  : <span className="pv-dish-img pv-dish-ph" aria-hidden="true">{p.name.slice(0, 1)}</span>}
                <div className="pv-dish-body">
                  <button type="button" className="pv-dish-open" disabled={!p.is_available}
                    onClick={() => { setSheet(p); setSheetAddons(lines[p.id]?.addonIds ?? []); }}>
                    <strong>{p.name}</strong>
                    {p.description && <span>{p.description}</span>}
                    {hasAddons && <em>Adicionais ›</em>}
                  </button>
                  <div className="pv-dish-foot"><span className="pv-price">{formatBRL(p.price_cents)}</span>
                    {p.is_available ? <span className="pv-stepper">
                      <button type="button" aria-label={`Tirar ${p.name}`} disabled={qty === 0}
                        onClick={() => setQty(p, qty - 1, lines[p.id]?.addonIds, lines[p.id]?.addonCents, lines[p.id]?.addonNames)}>−</button>
                      <b>{qty}</b>
                      <button type="button" aria-label={`Adicionar ${p.name}`} className="plus"
                        onClick={() => hasAddons && qty === 0
                          ? (setSheet(p), setSheetAddons([]))
                          : setQty(p, qty + 1, lines[p.id]?.addonIds, lines[p.id]?.addonCents, lines[p.id]?.addonNames)}>+</button>
                    </span> : <span className="pv-soldout">Esgotado hoje</span>}
                  </div>
                </div></article>;
            })}</div></div>)}
          <p className="pv-end">Fim do cardápio — sem rolagem infinita</p>
        </>}

        {step === 2 && <>
          <h2>Como você quer receber?</h2>
          <div className="pv-opts">
            {([["table", "Na mesa", "QR da mesa, sem taxa"], ["delivery", "Delivery", "Entrega no seu endereço"],
               ["pickup", "Retirada", "Buscar no balcão"]] as [Fulfillment, string, string][]).map(([k, t, s]) => (
              <button key={k} type="button" aria-pressed={fulfillment === k}
                className={fulfillment === k ? "pv-opt on" : "pv-opt"} onClick={() => setFulfillment(k)}>
                <strong>{t}</strong><span>{s}</span>
                <em>{k === "delivery" ? `a partir de ${formatBRL(Math.min(settings.deliveryFeeCents,
                  ...data.deliveryZones.map((z) => z.fee_cents)))}` : "sem taxa"}</em>
              </button>))}
          </div>
          {fulfillment === "table" && (tableNumber
            ? <p className="pv-note">Você está na <strong>Mesa {tableNumber}</strong> (QR) — a conta fecha na mesa.</p>
            : <><h3>Qual é a sua mesa?</h3><div className="pv-tables">
                {data.tables.map((t) => <button key={t.id} type="button" aria-pressed={tableId === t.id}
                  className={tableId === t.id ? "pv-table on" : "pv-table"} onClick={() => setTableId(t.id)}>
                  {t.image_url && /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={t.image_url} alt="" />}Mesa {t.number}{t.area_name ? ` · ${t.area_name}` : ""}</button>)}
              </div>{data.tables.length === 0 && <p className="pv-note">Nenhuma mesa cadastrada — peça pelo QR da mesa.</p>}</>)}
          {fulfillment === "delivery" && <>
            <h3>Seu bairro (zona de entrega)</h3>
            <div className="pv-opts">{data.deliveryZones.map((z) => (
              <button key={z.id} type="button" aria-pressed={zoneId === z.id}
                className={zoneId === z.id ? "pv-opt on" : "pv-opt"}
                onClick={() => { setZoneId(z.id); if (z.neighborhoods[0]) setDistrict(z.neighborhoods[0]); }}>
                <strong>{z.name}</strong><span>{z.eta_minutes ? `${z.eta_minutes} min` : ""}</span>
                <em>taxa {formatBRL(z.fee_cents)}</em></button>))}
            </div>
            <div className="pv-note">Itens {formatBRL(subtotal)} · Taxa {formatBRL(fee)} ·
              <strong> Total com taxa {formatBRL(subtotal + fee)}</strong> — nada de surpresa.</div>
          </>}
          {fulfillment === "pickup" && <p className="pv-note">Retirada no balcão{address ? ` · ${address}` : ""}.
            {settings.etaMinutes ? ` Pronto em ~${settings.etaMinutes} min depois que a loja confirmar.` : ""} Sem taxa.</p>}
        </>}

        {step === 3 && <>
          <h2>Seus dados</h2><p className="pv-sub">Só o mínimo, sem cadastro.</p>
          <label>Nome<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
          <label>WhatsApp com DDD<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" /></label>
          {fulfillment === "delivery" && <>
            <div className="pv-row"><label>Rua<input value={street} onChange={(e) => setStreet(e.target.value)} /></label>
            <label>Número<input value={number} onChange={(e) => setNumber(e.target.value)} /></label></div>
            <label>Bairro<input value={district} onChange={(e) => setDistrict(e.target.value)} /></label>
            <label>Complemento (opcional)<input value={complement} onChange={(e) => setComplement(e.target.value)} /></label>
          </>}
          {fulfillment === "table" && <p className="pv-note">Conta fecha na mesa{tableNumber ? ` ${tableNumber}` : ""}.</p>}
          <label>Observação (opcional)<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        </>}

        {step === 4 && <>
          <h2>Como você quer pagar?</h2>
          <div className="pv-opts">
            {([["pix", "Pix", "A loja confirma o recebimento"], ["card", "Cartão", "Na entrega/mesa"],
               ["cash", "Dinheiro", "Na entrega/mesa"]] as [PaymentMethod, string, string][]).map(([k, t, s]) => (
              <button key={k} type="button" aria-pressed={payment === k}
                className={payment === k ? "pv-opt on" : "pv-opt"} onClick={() => setPayment(k)}>
                <strong>{t}</strong><span>{s}</span>{k === "pix" && <em>recomendado</em>}</button>))}
          </div>
          {payment === "cash" && <label>Troco pra quanto? (opcional)
            <input value={changeFor} onChange={(e) => setChangeFor(e.target.value)} inputMode="decimal" placeholder="Ex.: 50" /></label>}
          <details className="pv-coupon"><summary>Tenho um cupom</summary>
            <div className="pv-row"><input value={couponInput} aria-label="Código do cupom"
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())} />
              <button type="button" className="pv-btn2" onClick={applyCoupon}>Aplicar</button></div>
            {couponMsg && <p role="status">{couponMsg}</p>}
          </details>
        </>}
        {error && <p className="pv-error" role="alert">{error}</p>}
      </section>

      <aside className="pv-summary"><h3>Resumo</h3>
        {lineList.length === 0 ? <p>Nenhum item ainda.</p> : <>
          {lineList.map((l) => <p key={l.product.id} className="pv-line">
            <span>{l.qty}× {l.product.name}{l.addonNames.length ? <small>{l.addonNames.join(", ")}</small> : null}</span>
            <b>{formatBRL(l.qty * (l.product.price_cents + l.addonCents))}</b></p>)}
          <p className="pv-line"><span>Subtotal</span><b>{formatBRL(subtotal)}</b></p>
          <p className="pv-line"><span>{fulfillment === "delivery" ? "Taxa de entrega" : "Recebimento"}</span>
            <b>{fee ? formatBRL(fee) : "sem taxa"}</b></p>
          {discount > 0 && coupon && <p className="pv-line pv-discount">
            <span>Cupom {coupon.code}</span><b>-{formatBRL(discount)}</b></p>}
          <p className="pv-line pv-total"><span>Total</span><b>{formatBRL(totalCents)}</b></p>
        </>}
      </aside>
      </div>

      <footer className="pv-footer">
        {step < 4
          ? <button type="button" className="pv-cta" disabled={Boolean(gate) || !settings.accepting}
              onClick={() => go(step + 1)}>
              {gate ?? `Continuar · ${itemCount} ${itemCount === 1 ? "item" : "itens"} · ${formatBRL(step >= 2 ? totalCents : subtotal)}`}
            </button>
          : <button type="button" className="pv-cta" disabled={sending || !settings.accepting} onClick={submit}>
              {sending ? "Enviando…" : `Enviar pedido · ${formatBRL(totalCents)}`}</button>}
        <p>Você pode voltar sem perder nada · pedido real, a loja recebe na hora</p>
      </footer>

      {sheet && <div className="pv-sheet-bg" role="dialog" aria-modal="true" aria-label={`Adicionais de ${sheet.name}`}>
        <div className="pv-sheet"><h3>{sheet.name}</h3>
          {sheet.description && <p>{sheet.description}</p>}
          {(data.addonsByProduct[sheet.id] ?? []).map((g) => <fieldset key={g.id}><legend>{g.name}</legend>
            {g.options.map((o) => <label key={o.id} className="pv-extra">
              <input type="checkbox" checked={sheetAddons.includes(o.id)}
                onChange={(e) => setSheetAddons((cur) => e.target.checked ? [...cur, o.id] : cur.filter((x) => x !== o.id))} />
              <span>{o.name}</span><b>{o.extra_price_cents ? `+ ${formatBRL(o.extra_price_cents)}` : "grátis"}</b></label>)}
          </fieldset>)}
          <button type="button" className="pv-cta" onClick={() => {
            const opts = (data.addonsByProduct[sheet.id] ?? []).flatMap((g) => g.options).filter((o) => sheetAddons.includes(o.id));
            setQty(sheet, Math.max(1, lines[sheet.id]?.qty ?? 0), sheetAddons,
              opts.reduce((n, o) => n + o.extra_price_cents, 0), opts.map((o) => o.name));
            setSheet(null);
          }}>Adicionar · {formatBRL(sheet.price_cents + (data.addonsByProduct[sheet.id] ?? [])
            .flatMap((g) => g.options).filter((o) => sheetAddons.includes(o.id))
            .reduce((n, o) => n + o.extra_price_cents, 0))}</button>
          <button type="button" className="pv-btn2" onClick={() => setSheet(null)}>Fechar</button>
        </div></div>}
    </main>
  );
}
