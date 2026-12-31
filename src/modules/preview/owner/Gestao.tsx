/**
 * Preview real do dono — Gestão: Clientes/CRM+cupons, Cardápio admin
 * e QR Codes/mesas. Server components sobre os MESMOS services e
 * server actions do painel oficial (/manager/customers, /catalog,
 * /qr): permissão por papel e validação continuam no servidor.
 * Nada aqui inventa dado: cliente vem de pedido real, margem só com
 * custo cadastrado, QR é gerado do link público real.
 *
 * Pendência conhecida: as actions de customers/catalog/qr ainda
 * redirecionam para as telas oficiais (sem back_to como orders).
 * Os forms já mandam back_to do preview para quando isso for ligado.
 */
import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatBRL, formatDate, formatDateTime } from "@/lib/format";
import { publicImageUrl } from "@/lib/manager/storage";
import {
  couponDiscountCents,
  filterCustomers,
  phoneDigits,
  renderWhatsappMessage,
  summarizeCustomers,
  whatsappLink,
  SEGMENT_LABELS,
  type Coupon,
} from "@/modules/crm/calc";
import { getCrmSettings, listCoupons, listCrmOrders } from "@/modules/crm/service";
import {
  deleteCouponAction,
  saveCouponAction,
  saveCrmSettingsAction,
} from "@/app/(manager)/manager/customers/actions";
import { listCategories, listProducts } from "@/modules/catalog/service";
import type { Category, Product } from "@/modules/catalog/types";
import {
  createCategoryAction,
  createProductAction,
  deleteCategoryAction,
  deleteProductAction,
  updateCategoryAction,
  updateProductAction,
} from "@/app/(manager)/manager/catalog/actions";
import { listQrCodes, listServiceAreas, listTables } from "@/modules/qr/service";
import type { ServiceArea } from "@/modules/qr/types";
import { menuUrl, qrSvgDataUrl, resolvePublicOrigin, tableMenuUrl } from "@/modules/qr/url";
import {
  createTableAction,
  deleteTableAction,
  updateTableAction,
  uploadTablePhotoAction,
} from "@/app/(manager)/manager/qr/actions";

export interface GestaoSearchParams {
  error?: string;
  saved?: string;
  q?: string;
  segment?: string;
  aba?: string;
}

interface GestaoProps {
  client: SupabaseClient;
  tenantId: string;
  searchParams?: GestaoSearchParams;
}

const grid = { display: "grid", gap: 12 } as const;
const cols2 = {
  display: "grid",
  gap: 12,
  gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
} as const;
const full = { width: "100%", boxSizing: "border-box" } as const;
const danger = { color: "var(--pv-brasa)", borderColor: "var(--pv-brasa)" } as const;

const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** ISO -> valor de input datetime-local em America/Sao_Paulo. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso)).replace(" ", "T");
}

/** Telefone mascarado na tela: DDD + últimos 4. O número inteiro só
 * vai no link individual de WhatsApp (quem envia é o dono). */
function maskPhone(phone: string | null): string {
  const d = phoneDigits(phone);
  if (d.length < 10) return "sem telefone";
  const local = d.length > 11 ? d.slice(-11) : d;
  return `(${local.slice(0, 2)}) •••••-${local.slice(-4)}`;
}

function Notices({ searchParams, saved, errors }: {
  searchParams?: GestaoSearchParams;
  saved: Record<string, string>;
  errors: Record<string, string>;
}) {
  const savedMsg = searchParams?.saved ? saved[searchParams.saved] : undefined;
  const rawError = searchParams?.error;
  let errorMsg = rawError ? errors[rawError] : undefined;
  if (rawError && !errorMsg) {
    try { errorMsg = decodeURIComponent(rawError); } catch { errorMsg = rawError; }
  }
  return <>
    {savedMsg && <p className="pv-note" role="status">{savedMsg}</p>}
    {errorMsg && <p className="pv-error" role="alert">{errorMsg}</p>}
  </>;
}

/* ---------------- Clientes / CRM + cupons ---------------- */

function CouponFields({ coupon }: { coupon?: Coupon }) {
  return <div style={cols2}>
    <label>Código
      <input name="code" required maxLength={40} defaultValue={coupon?.code ?? ""}
        placeholder="Ex.: BEMVINDO10" autoComplete="off" style={{ ...full, textTransform: "uppercase" }} />
    </label>
    <label>Descrição (opcional)
      <input name="description" maxLength={160} defaultValue={coupon?.description ?? ""}
        placeholder="Ex.: 10% na primeira compra" style={full} />
    </label>
    <label>Tipo de desconto
      <select name="kind" defaultValue={coupon?.kind ?? "percent"}>
        <option value="percent">Percentual (%)</option>
        <option value="fixed">Valor fixo (R$)</option>
      </select>
    </label>
    <label>% de desconto (se percentual)
      <input name="percent_off" type="number" min={1} max={100} inputMode="numeric"
        defaultValue={coupon?.percent_off ?? ""} placeholder="10" style={full} />
    </label>
    <label>Valor (R$, se fixo)
      <input name="amount" inputMode="decimal"
        defaultValue={coupon?.amount_cents ? centsToInput(coupon.amount_cents) : ""}
        placeholder="5,00" style={full} />
    </label>
    <label>Pedido mínimo (R$, sobre o subtotal)
      <input name="min_subtotal" inputMode="decimal"
        defaultValue={coupon ? centsToInput(coupon.min_subtotal_cents) : "0,00"} style={full} />
    </label>
    <label>Limite total de usos (vazio = sem limite)
      <input name="max_uses" type="number" min={1} inputMode="numeric"
        defaultValue={coupon?.max_uses ?? ""} style={full} />
    </label>
    <label>Usos por cliente (vazio = sem limite)
      <input name="max_uses_per_customer" type="number" min={1} inputMode="numeric"
        defaultValue={coupon?.max_uses_per_customer ?? ""} style={full} />
    </label>
    <label>Começa em (opcional)
      <input name="starts_at" type="datetime-local" defaultValue={toLocalInput(coupon?.starts_at ?? null)} style={full} />
    </label>
    <label>Termina em (opcional)
      <input name="ends_at" type="datetime-local" defaultValue={toLocalInput(coupon?.ends_at ?? null)} style={full} />
    </label>
    <label className="pv-extra">
      <input type="checkbox" name="is_active" defaultChecked={coupon?.is_active ?? true} />
      Cupom ativo
    </label>
  </div>;
}

/** Preview textual do desconto sobre uma base REAL (ticket médio dos
 * concluídos ou pedido mínimo do cupom). Sem base real, só a regra. */
function couponPreviewText(coupon: Coupon, avgTicketCents: number): string {
  const rule = coupon.kind === "percent"
    ? `${coupon.percent_off ?? 0}% sobre o subtotal (a taxa de entrega não entra)`
    : `${formatBRL(coupon.amount_cents ?? 0)} sobre o subtotal (a taxa de entrega não entra)`;
  const base = avgTicketCents > 0 ? avgTicketCents : coupon.min_subtotal_cents;
  if (base <= 0) return `Regra: ${rule}. Sem pedidos concluídos nem pedido mínimo, não há base real para simular o valor.`;
  const baseLabel = avgTicketCents > 0
    ? `num subtotal do seu ticket médio real (${formatBRL(base)})`
    : `num subtotal no pedido mínimo (${formatBRL(base)})`;
  const discount = couponDiscountCents(coupon, base);
  return `Regra: ${rule}. ${baseLabel}, o desconto seria ${formatBRL(discount)} e o cliente pagaria ` +
    `${formatBRL(base - discount)} de subtotal — esses ${formatBRL(discount)} saem da sua margem, antes de custo e taxa.`;
}

export async function Clientes({ client, tenantId, searchParams }: GestaoProps) {
  const [couponsRes, ordersRes, settingsRes] = await Promise.allSettled([
    listCoupons(client, tenantId),
    listCrmOrders(client, tenantId),
    getCrmSettings(client, tenantId),
  ]);
  const coupons = couponsRes.status === "fulfilled" ? couponsRes.value : [];
  const orders = ordersRes.status === "fulfilled" ? ordersRes.value : [];
  const settings = settingsRes.status === "fulfilled" ? settingsRes.value : null;
  const goneDays = settings?.goneDays ?? 30;
  const customers = summarizeCustomers(orders, goneDays);
  const visible = filterCustomers(customers, searchParams?.q ?? "", searchParams?.segment ?? "todos");
  const counts = {
    novo: customers.filter((c) => c.segment === "novo").length,
    recorrente: customers.filter((c) => c.segment === "recorrente").length,
    sumido: customers.filter((c) => c.segment === "sumido").length,
  };
  const completedOrders = customers.reduce((n, c) => n + c.completedOrders, 0);
  const avgTicketCents = completedOrders > 0
    ? Math.round(customers.reduce((n, c) => n + c.totalCents, 0) / completedOrders)
    : 0;

  return <section>
    <h2>Clientes</h2>
    <Notices searchParams={searchParams}
      saved={{
        coupon: "Cupom salvo. Ele já vale no checkout do cardápio.",
        "coupon-deleted": "Cupom excluído. Pedidos antigos mantêm o desconto registrado.",
        crm: "Configurações de clientes salvas.",
      }}
      errors={{
        "coupon-invalid": "Confira o cupom: código, desconto, validade e limites precisam ser válidos.",
        "coupon-duplicate": "Já existe um cupom com esse código neste restaurante.",
        "coupon-save": "Não foi possível salvar o cupom. Tente de novo.",
        "crm-invalid": "Confira o limiar de dias (1 a 365) e o modelo de mensagem.",
        "crm-save": "Não foi possível salvar as configurações do CRM. Tente de novo.",
      }} />
    {couponsRes.status !== "fulfilled" && <p className="pv-error" role="alert">Não foi possível carregar os cupons agora.</p>}
    {ordersRes.status !== "fulfilled" && <p className="pv-error" role="alert">Não foi possível carregar os clientes agora.</p>}
    {!settings && <p className="pv-note">Configurações do CRM indisponíveis agora — usando o padrão de 30 dias para “sumido” só nesta exibição.</p>}

    <p className="pv-sub">
      Quem já pediu de verdade (cancelados não contam; total e ticket só de concluídos).
      Sumido = último pedido há mais de {goneDays} dias. Telefone mascarado na tela.
    </p>
    <section className="pv-metrics" style={{ margin: "14px 0" }}>
      <div className="pv-metric"><span>Clientes</span><b>{customers.length}</b></div>
      <div className="pv-metric"><span>Recorrentes</span><b>{counts.recorrente}</b></div>
      <div className="pv-metric"><span>Sumidos</span><b>{counts.sumido}</b></div>
      <div className="pv-metric"><span>Novos</span><b>{counts.novo}</b></div>
      <div className="pv-metric"><span>Ticket médio (concluídos)</span>
        <b>{avgTicketCents > 0 ? formatBRL(avgTicketCents) : "—"}</b></div>
    </section>

    <form method="get" style={cols2}>
      <input type="hidden" name="aba" value="clientes" />
      <label>Buscar por nome ou telefone
        <input name="q" defaultValue={searchParams?.q ?? ""} placeholder="Ex.: Maria" style={full} />
      </label>
      <label>Segmento
        <select name="segment" defaultValue={searchParams?.segment ?? "todos"}>
          <option value="todos">Todos</option>
          <option value="sumido">Sumidos</option>
          <option value="recorrente">Recorrentes</option>
          <option value="novo">Novos</option>
        </select>
      </label>
      <button type="submit" className="pv-btn2" style={{ alignSelf: "end" }}>Buscar</button>
    </form>

    <div className="pv-queue" style={{ marginTop: 14 }}>
      {customers.length === 0
        ? <p className="pv-note">Nenhum cliente ainda. Quando pedidos com nome ou telefone entrarem, eles aparecem aqui automaticamente — sem cadastro manual.</p>
        : visible.length === 0
          ? <p className="pv-note">Nenhum cliente bate com essa busca/filtro.</p>
          : visible.map((c) => {
            const link = settings
              ? whatsappLink(c.phone, renderWhatsappMessage(settings.whatsappTemplate, c.name))
              : null;
            return <article key={c.key} className={c.segment === "sumido" ? "pv-card late" : "pv-card"}>
              <strong>{c.name}</strong>{" "}
              <span className={c.segment === "sumido" ? "pv-wait" : "pv-sub"}>{SEGMENT_LABELS[c.segment]}</span>
              <p className="pv-sub" style={{ margin: "6px 0" }}>
                {maskPhone(c.phone)} · {c.orders} pedido{c.orders === 1 ? "" : "s"} · total {formatBRL(c.totalCents)}
                {" · "}ticket {formatBRL(c.ticketCents)} · último {formatDate(c.lastOrderAt)}
                {" ("}{c.daysSinceLast === 0 ? "hoje" : `há ${c.daysSinceLast} dia${c.daysSinceLast === 1 ? "" : "s"}`}{")"}
              </p>
              {link
                ? <a href={link} target="_blank" rel="noopener noreferrer" className="pv-btn2"
                    style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
                    Chamar no WhatsApp</a>
                : <span className="pv-sub">Sem WhatsApp válido</span>}
            </article>;
          })}
    </div>
    <p className="pv-sub">
      O botão abre o seu WhatsApp com a mensagem pronta, um cliente por vez — quem envia é você.
      Não há envio em massa nem disparo automático.
    </p>

    <h2>Configuração de sumidos e mensagem</h2>
    <form action={saveCrmSettingsAction} className="pv-card" style={grid}>
      <input type="hidden" name="back_to" value="/preview/manager?tela=clientes" />
      <label>Considerar sumido após (dias sem pedir)
        <input name="gone_days" type="number" min={1} max={365} inputMode="numeric"
          defaultValue={goneDays} required style={full} />
      </label>
      <label>Modelo da mensagem de WhatsApp (use {"{nome}"} para o primeiro nome)
        <textarea name="whatsapp_template" required maxLength={1000} rows={3}
          defaultValue={settings?.whatsappTemplate ?? ""} />
      </label>
      <button type="submit" className="pv-cta" style={{ width: "100%" }}>Salvar configurações</button>
    </form>

    <h2>Cupons</h2>
    <p className="pv-sub">
      Desconto sobre o subtotal, calculado e limitado no servidor. O cliente digita o código no
      checkout; limite total e por cliente nunca passam, mesmo com dois pedidos ao mesmo tempo.
      Pedido cancelado devolve o uso.
    </p>
    <div className="pv-queue">
      {coupons.length === 0
        ? <p className="pv-note">Nenhum cupom criado ainda. Crie o primeiro abaixo.</p>
        : coupons.map((coupon) => <details key={coupon.id} className="pv-card">
          <summary>
            {coupon.code} · {coupon.kind === "percent" ? `${coupon.percent_off}%` : formatBRL(coupon.amount_cents ?? 0)}
            {coupon.min_subtotal_cents > 0 ? ` · mínimo ${formatBRL(coupon.min_subtotal_cents)}` : ""}
            {" · "}{coupon.uses} uso{coupon.uses === 1 ? "" : "s"}{coupon.max_uses ? ` de ${coupon.max_uses}` : ""}
            {coupon.is_active ? "" : " · inativo"}
          </summary>
          <p className="pv-sub">
            {coupon.description ? `${coupon.description} · ` : ""}
            {coupon.max_uses_per_customer ? `até ${coupon.max_uses_per_customer} por cliente · ` : ""}
            {coupon.starts_at ? `começa ${formatDateTime(coupon.starts_at)} · ` : ""}
            {coupon.ends_at ? `termina ${formatDateTime(coupon.ends_at)}` : "sem data de término"}
          </p>
          <p className="pv-note" style={{ marginTop: 0 }}>{couponPreviewText(coupon, avgTicketCents)}</p>
          <form action={saveCouponAction} style={grid}>
            <input type="hidden" name="coupon_id" value={coupon.id} />
            <input type="hidden" name="back_to" value="/preview/manager?tela=clientes" />
            <CouponFields coupon={coupon} />
            <button type="submit" className="pv-cta" style={{ width: "100%" }}>Salvar cupom</button>
          </form>
          <form action={deleteCouponAction} style={{ marginTop: 10 }}>
            <input type="hidden" name="coupon_id" value={coupon.id} />
            <input type="hidden" name="back_to" value="/preview/manager?tela=clientes" />
            <button type="submit" className="pv-btn2" style={danger}>Excluir cupom</button>
          </form>
        </details>)}
    </div>

    <form action={saveCouponAction} className="pv-card" style={{ ...grid, marginTop: 14 }}>
      <input type="hidden" name="back_to" value="/preview/manager?tela=clientes" />
      <strong>Novo cupom</strong>
      <CouponFields />
      <button type="submit" className="pv-cta" style={{ width: "100%" }}>Criar cupom</button>
    </form>
  </section>;
}

/* ---------------- Cardápio admin ---------------- */

function marginText(product: Product): string {
  if (product.cost_cents === null) return "Custo não cadastrado — margem desconhecida.";
  const margin = product.price_cents - product.cost_cents;
  const pct = product.price_cents > 0
    ? ` (${(Math.round((margin / product.price_cents) * 1000) / 10).toString().replace(".", ",")}%)`
    : "";
  return margin < 0
    ? `No vermelho: margem ${formatBRL(margin)}${pct} · custo ${formatBRL(product.cost_cents)}`
    : `Margem ${formatBRL(margin)}${pct} · custo ${formatBRL(product.cost_cents)}`;
}

function ProductFields({ product, categories }: { product?: Product; categories: Category[] }) {
  return <div style={cols2}>
    <label>Nome
      <input name="name" required maxLength={120} defaultValue={product?.name ?? ""}
        placeholder="Ex.: X-Burger" style={full} />
    </label>
    <label>Categoria
      <select name="category_id" required defaultValue={product?.category_id ?? categories[0]?.id ?? ""}>
        {categories.map((c) => <option key={c.id} value={c.id}>
          {c.name}{c.is_active ? "" : " (inativa)"}</option>)}
      </select>
    </label>
    <label>Descrição (opcional)
      <input name="description" maxLength={500} defaultValue={product?.description ?? ""} style={full} />
    </label>
    <label>Preço (R$)
      <input name="price" required inputMode="decimal"
        defaultValue={product ? centsToInput(product.price_cents) : ""} placeholder="25,00" style={full} />
    </label>
    <label>Custo direto (R$, opcional — alimenta a margem)
      <input name="cost" inputMode="decimal"
        defaultValue={product?.cost_cents != null ? centsToInput(product.cost_cents) : ""}
        placeholder="9,00" style={full} />
    </label>
    <label>Ordem no cardápio
      <input name="sort_order" type="number" inputMode="numeric"
        defaultValue={product?.sort_order ?? 0} style={full} />
    </label>
    <label className="pv-extra">
      <input type="checkbox" name="is_available" defaultChecked={product?.is_available ?? true} />
      Disponível (desmarcar pausa no cardápio do cliente)
    </label>
    <label className="pv-extra">
      <input type="checkbox" name="is_featured" defaultChecked={product?.is_featured ?? false} />
      Destaque
    </label>
  </div>;
}

/** Pausar/reativar sem apagar nada: mesma updateProductAction com os
 * campos atuais ocultos e só is_available invertido. Sem
 * assembly_present, a montagem salva fica intacta. */
function PauseProductForm({ product }: { product: Product }) {
  return <form action={updateProductAction}>
    <input type="hidden" name="id" value={product.id} />
    <input type="hidden" name="category_id" value={product.category_id} />
    <input type="hidden" name="name" value={product.name} />
    <input type="hidden" name="description" value={product.description ?? ""} />
    <input type="hidden" name="price" value={centsToInput(product.price_cents)} />
    <input type="hidden" name="cost" value={product.cost_cents != null ? centsToInput(product.cost_cents) : ""} />
    <input type="hidden" name="sort_order" value={product.sort_order} />
    {product.is_featured && <input type="hidden" name="is_featured" value="on" />}
    {!product.is_available && <input type="hidden" name="is_available" value="on" />}
    <input type="hidden" name="back_to" value="/preview/manager?tela=pratos" />
    <button type="submit" className="pv-btn2">
      {product.is_available ? "Pausar no cardápio do cliente" : "Reativar no cardápio do cliente"}
    </button>
  </form>;
}

export async function CardapioAdmin({ client, tenantId, searchParams }: GestaoProps) {
  const [categoriesRes, productsRes] = await Promise.allSettled([
    listCategories(client, tenantId),
    listProducts(client, tenantId),
  ]);
  const categories = categoriesRes.status === "fulfilled" ? categoriesRes.value : [];
  const products = productsRes.status === "fulfilled" ? productsRes.value : [];
  const query = (searchParams?.q ?? "").trim().toLowerCase();
  const visibleProducts = query
    ? products.filter((p) => p.name.toLowerCase().includes(query))
    : products;
  const byCategory = new Map<string, Product[]>();
  for (const p of visibleProducts) {
    const list = byCategory.get(p.category_id) ?? [];
    list.push(p);
    byCategory.set(p.category_id, list);
  }
  const knownIds = new Set(categories.map((c) => c.id));
  const orphans = visibleProducts.filter((p) => !knownIds.has(p.category_id));
  const paused = products.filter((p) => !p.is_available).length;
  const withoutCost = products.filter((p) => p.cost_cents === null).length;

  const productCard = (product: Product) => <article key={product.id}
    className={product.is_available ? "pv-card" : "pv-card late"}>
    <strong>{product.name}</strong>{" "}
    <span className="pv-price">{formatBRL(product.price_cents)}</span>
    {!product.is_available && <span className="pv-wait"> · pausado</span>}
    {product.is_featured && <span className="pv-sub"> · destaque</span>}
    {product.description && <p className="pv-sub" style={{ margin: "6px 0" }}>{product.description}</p>}
    <p className={product.cost_cents !== null && product.price_cents - product.cost_cents < 0 ? "pv-wait" : "pv-sub"}
      style={{ margin: "6px 0" }}>{marginText(product)}</p>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      <PauseProductForm product={product} />
      <form action={deleteProductAction}>
        <input type="hidden" name="id" value={product.id} />
        <input type="hidden" name="back_to" value="/preview/manager?tela=pratos" />
        <button type="submit" className="pv-btn2" style={danger}>Arquivar produto</button>
      </form>
    </div>
    <details style={{ marginTop: 10 }}>
      <summary style={{ cursor: "pointer", fontWeight: 800, minHeight: 44 }}>Editar produto</summary>
      <form action={updateProductAction} style={grid}>
        <input type="hidden" name="id" value={product.id} />
        <input type="hidden" name="back_to" value="/preview/manager?tela=pratos" />
        <ProductFields product={product} categories={categories} />
        <button type="submit" className="pv-cta" style={{ width: "100%" }}>Salvar produto</button>
      </form>
    </details>
  </article>;

  return <section>
    <h2>Cardápio</h2>
    <Notices searchParams={searchParams}
      saved={{ "1": "Salvo. Já vale no cardápio do cliente." }}
      errors={{
        save: "Não foi possível salvar. Confira os campos e tente de novo.",
        price: "Preço inválido. Use o formato 12,50.",
        has_products: "Esta categoria ainda tem produtos. Arquive ou mova os produtos antes de arquivar a categoria.",
        filetype: "A foto precisa ser uma imagem (JPG, PNG ou WebP).",
        filesize: "A foto pode ter no máximo 5 MB.",
      }} />
    {categoriesRes.status !== "fulfilled" && <p className="pv-error" role="alert">Não foi possível carregar as categorias agora.</p>}
    {productsRes.status !== "fulfilled" && <p className="pv-error" role="alert">Não foi possível carregar os produtos agora.</p>}

    <p className="pv-sub">
      Pausar reflete na hora no cardápio do cliente (item indisponível, sem apagar nada).
      Arquivar tira do cardápio mantendo o histórico dos pedidos.
    </p>
    <section className="pv-metrics" style={{ margin: "14px 0" }}>
      <div className="pv-metric"><span>Categorias ativas</span>
        <b>{categories.filter((c) => c.is_active).length}/{categories.length}</b></div>
      <div className="pv-metric"><span>Produtos</span><b>{products.length}</b></div>
      <div className="pv-metric"><span>Pausados</span><b>{paused}</b></div>
      <div className="pv-metric"><span>Sem custo (margem desconhecida)</span><b>{withoutCost}</b></div>
    </section>

    <form method="get" style={cols2}>
      <input type="hidden" name="aba" value="pratos" />
      <label>Buscar produto
        <input name="q" defaultValue={searchParams?.q ?? ""} placeholder="Ex.: burger" style={full} />
      </label>
      <button type="submit" className="pv-btn2" style={{ alignSelf: "end" }}>Buscar</button>
    </form>

    <h2>Categorias</h2>
    <div className="pv-queue">
      {categories.length === 0
        ? <p className="pv-note">Nenhuma categoria ainda. Crie a primeira abaixo — os produtos vivem dentro das categorias.</p>
        : categories.map((category) => {
          const count = products.filter((p) => p.category_id === category.id).length;
          return <article key={category.id} className="pv-card">
            <strong>{category.name}</strong>{" "}
            <span className="pv-sub">{category.is_active ? "ativa" : "inativa"} · {count} produto{count === 1 ? "" : "s"}</span>
            <details style={{ marginTop: 8 }}>
              <summary style={{ cursor: "pointer", fontWeight: 800, minHeight: 44 }}>Editar categoria</summary>
              <form action={updateCategoryAction} style={grid}>
                <input type="hidden" name="id" value={category.id} />
                <input type="hidden" name="back_to" value="/preview/manager?tela=pratos" />
                <div style={cols2}>
                  <label>Nome
                    <input name="name" required maxLength={80} defaultValue={category.name} style={full} />
                  </label>
                  <label>Ordem
                    <input name="sort_order" type="number" inputMode="numeric"
                      defaultValue={category.sort_order} style={full} />
                  </label>
                  <label className="pv-extra">
                    <input type="checkbox" name="is_active" defaultChecked={category.is_active} />
                    Ativa (visível no cardápio do cliente)
                  </label>
                </div>
                <button type="submit" className="pv-cta" style={{ width: "100%" }}>Salvar categoria</button>
              </form>
              <form action={deleteCategoryAction} style={{ marginTop: 10 }}>
                <input type="hidden" name="id" value={category.id} />
                <input type="hidden" name="back_to" value="/preview/manager?tela=pratos" />
                <button type="submit" className="pv-btn2" style={danger}>Arquivar categoria</button>
              </form>
            </details>
          </article>;
        })}
    </div>
    <form action={createCategoryAction} className="pv-card" style={{ ...grid, marginTop: 14 }}>
      <input type="hidden" name="back_to" value="/preview/manager?tela=pratos" />
      <strong>Nova categoria</strong>
      <div style={cols2}>
        <label>Nome
          <input name="name" required maxLength={80} placeholder="Ex.: Lanches" style={full} />
        </label>
        <label>Ordem
          <input name="sort_order" type="number" inputMode="numeric" defaultValue={0} style={full} />
        </label>
        <label className="pv-extra">
          <input type="checkbox" name="is_active" defaultChecked />
          Ativa (visível no cardápio do cliente)
        </label>
      </div>
      <button type="submit" className="pv-cta" style={{ width: "100%" }}>Criar categoria</button>
    </form>

    <h2>Produtos</h2>
    {products.length === 0
      ? <p className="pv-note">Nenhum produto ainda. Crie o primeiro abaixo.</p>
      : visibleProducts.length === 0
        ? <p className="pv-note">Nenhum produto bate com essa busca.</p>
        : <>
          {categories.map((category) => {
            const list = byCategory.get(category.id) ?? [];
            if (list.length === 0) return null;
            return <div key={category.id}>
              <h3 className="pv-cat-title">{category.name}{category.is_active ? "" : " (inativa)"}</h3>
              <div className="pv-queue">{list.map(productCard)}</div>
            </div>;
          })}
          {orphans.length > 0 && <div>
            <h3 className="pv-cat-title">Sem categoria visível</h3>
            <div className="pv-queue">{orphans.map(productCard)}</div>
          </div>}
        </>}

    <form action={createProductAction} encType="multipart/form-data" className="pv-card"
      style={{ ...grid, marginTop: 14 }}>
      <input type="hidden" name="back_to" value="/preview/manager?tela=pratos" />
      <strong>Novo produto</strong>
      {categories.length === 0
        ? <p className="pv-note" style={{ marginTop: 0 }}>Crie uma categoria acima antes do primeiro produto.</p>
        : <>
          <ProductFields categories={categories} />
          <label>Foto do prato (opcional, JPG/PNG/WebP até 5 MB)
            <input name="file" type="file" accept="image/jpeg,image/png,image/webp" style={full} />
          </label>
          <button type="submit" className="pv-cta" style={{ width: "100%" }}>Criar produto</button>
        </>}
    </form>
  </section>;
}

/* ---------------- QR Codes e mesas ---------------- */

/** Cartão de QR real: imagem gerada do link público (mesma
 * qrSvgDataUrl do /manager/qr), baixar SVG p/ imprimir e abrir. */
function QrBlock({ title, url, downloadName }: { title: string; url: string; downloadName: string }) {
  return <div style={{ display: "grid", justifyItems: "center", gap: 8, textAlign: "center" }}>
    <strong>{title}</strong>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={qrSvgDataUrl(url)} alt={`QR Code: ${title}`} width={176} height={176}
      style={{ width: 176, height: 176, maxWidth: "100%", background: "#fff", borderRadius: 12 }} />
    <span className="pv-sub" style={{ wordBreak: "break-all" }}>{url}</span>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
      <a href={qrSvgDataUrl(url)} download={downloadName} className="pv-btn2"
        style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
        Baixar SVG p/ imprimir</a>
      <a href={url} target="_blank" rel="noreferrer" className="pv-btn2"
        style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
        Abrir link</a>
    </div>
  </div>;
}

function AreaSelect({ areas, defaultValue }: { areas: ServiceArea[]; defaultValue?: string }) {
  return <label>Área
    <select name="area_id" defaultValue={defaultValue ?? ""}>
      <option value="">Sem área</option>
      {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  </label>;
}

export async function QrCodes({ client, tenantId, searchParams, tenantSlug }: GestaoProps & { tenantSlug: string }) {
  const [tablesRes, areasRes, qrRes] = await Promise.allSettled([
    listTables(client, tenantId),
    listServiceAreas(client, tenantId),
    listQrCodes(client, tenantId),
  ]);
  const tables = tablesRes.status === "fulfilled" ? tablesRes.value : [];
  const areas = areasRes.status === "fulfilled" ? areasRes.value : [];
  const qrCodes = qrRes.status === "fulfilled" ? qrRes.value : [];
  const areaById = new Map(areas.map((a) => [a.id, a]));
  const qrByTable = new Map(
    qrCodes.filter((q) => q.destination === "table" && q.table_id)
      .map((q) => [q.table_id as string, q]),
  );
  const menuQr = qrCodes.find((q) => q.destination === "menu") ?? null;

  const headerList = headers();
  const origin = resolvePublicOrigin(
    process.env.NEXT_PUBLIC_SITE_URL,
    headerList.get("host"),
    headerList.get("x-forwarded-proto"),
  );
  const generalUrl = menuUrl(origin, tenantSlug);

  return <section>
    <h2>QR Codes e mesas</h2>
    <Notices searchParams={searchParams}
      saved={{ "1": "Salvo." }}
      errors={{
        invalid: "Dados inválidos. O número da mesa vai de 1 a 9999 e o rótulo tem até 60 caracteres.",
        duplicate: "Já existe uma mesa com esse número.",
        limit: "Limite de mesas do seu plano atingido. Fale com a equipe da plataforma para subir de plano.",
        save: "Não foi possível salvar. Tente de novo.",
        area_invalid: "Dados da área inválidos. O nome tem até 60 caracteres.",
        area_duplicate: "Já existe uma área com esse nome.",
        file: "Escolha um arquivo de imagem para enviar.",
        filetype: "A foto precisa ser uma imagem (JPG, PNG ou WebP).",
        filesize: "A foto pode ter no máximo 5 MB.",
        upload: "Não foi possível enviar a foto agora. O cadastro foi salvo sem a foto — envie de novo pelo cartão da mesa.",
      }} />
    {tablesRes.status !== "fulfilled" && <p className="pv-error" role="alert">Não foi possível carregar as mesas agora.</p>}
    {qrRes.status !== "fulfilled" && <p className="pv-error" role="alert">Não foi possível carregar os QR Codes registrados agora.</p>}
    {areasRes.status !== "fulfilled" && <p className="pv-note">Áreas indisponíveis agora. Mesas e QR Codes abaixo continuam funcionando.</p>}

    <section className="pv-metrics" style={{ margin: "14px 0" }}>
      <div className="pv-metric"><span>Mesas</span><b>{tables.length}</b></div>
      <div className="pv-metric"><span>Áreas</span><b>{areas.length}</b></div>
      <div className="pv-metric"><span>QR geral</span><b>{menuQr ? "registrado" : "não registrado"}</b></div>
    </section>

    <h2>QR geral do cardápio</h2>
    <p className="pv-sub">
      Aponta para o menu público da loja — balcão, vitrine e delivery.
      {menuQr ? "" : " Ainda não registrado na plataforma; o QR abaixo já abre o link público real."}
    </p>
    <article className="pv-card" style={{ maxWidth: 420 }}>
      <QrBlock title="Cardápio da loja" url={generalUrl} downloadName={`qr-menu-${tenantSlug}.svg`} />
    </article>

    {areas.length > 0 && <>
      <h2>Áreas de serviço</h2>
      <div className="pv-queue">
        {areas.map((area) => {
          const areaTables = tables.filter((t) => t.area_id === area.id);
          return <article key={area.id} className="pv-card">
            {area.photo_path && <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={publicImageUrl(area.photo_path)} alt={`Foto da área ${area.name}`} loading="lazy"
                style={{ width: "100%", height: 112, objectFit: "cover", borderRadius: 12 }} />
            </>}
            <p style={{ margin: "8px 0 0" }}><strong>{area.name}</strong>{" "}
              <span className="pv-sub">
                {areaTables.length} mesa{areaTables.length === 1 ? "" : "s"}
                {areaTables.length > 0 ? `: ${areaTables.map((t) => t.number).join(", ")}` : ""}
              </span></p>
          </article>;
        })}
      </div>
    </>}

    <h2>Mesas do salão</h2>
    <div className="pv-queue">
      {tables.length === 0
        ? <p className="pv-note">Nenhuma mesa cadastrada ainda. Cadastre a primeira abaixo e o QR dela é gerado na hora, pronto para imprimir e colar na mesa.</p>
        : tables.map((table) => {
          const qr = qrByTable.get(table.id);
          const url = qr ? tableMenuUrl(origin, tenantSlug, table.number, qr.token) : generalUrl;
          const area = table.area_id ? areaById.get(table.area_id) : undefined;
          const thumbPath = table.photo_path ?? area?.photo_path ?? null;
          return <article key={table.id} className="pv-card" style={grid}>
            {thumbPath && <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={publicImageUrl(thumbPath)} alt={`Foto do local da mesa ${table.number}`} loading="lazy"
                style={{ width: "100%", height: 112, objectFit: "cover", borderRadius: 12 }} />
            </>}
            <span className="pv-sub">{area ? area.name : "Sem área"}</span>
            <QrBlock
              title={`Mesa ${table.number}${table.label ? ` · ${table.label}` : ""}`}
              url={url}
              downloadName={`qr-mesa-${table.number}-${tenantSlug}.svg`} />
            {!qr && <p className="pv-error" role="alert">
              Esta mesa está sem QR registrado — o código acima abre só o cardápio geral, sem identificar a mesa.</p>}

            <details>
              <summary style={{ cursor: "pointer", fontWeight: 800, minHeight: 44 }}>Editar mesa</summary>
              <form action={updateTableAction} style={grid}>
                <input type="hidden" name="table_id" value={table.id} />
                <input type="hidden" name="back_to" value="/preview/manager?tela=qr" />
                <div style={cols2}>
                  <label>Número
                    <input name="number" type="number" min={1} max={9999} required
                      defaultValue={table.number} style={full} />
                  </label>
                  <label>Rótulo (opcional)
                    <input name="label" maxLength={60} defaultValue={table.label ?? ""}
                      placeholder="Ex.: perto da janela" style={full} />
                  </label>
                  <AreaSelect areas={areas} defaultValue={table.area_id ?? ""} />
                </div>
                <button type="submit" className="pv-cta" style={{ width: "100%" }}>Salvar mesa</button>
              </form>
              <form action={uploadTablePhotoAction} encType="multipart/form-data" style={{ ...grid, marginTop: 12 }}>
                <input type="hidden" name="table_id" value={table.id} />
                <input type="hidden" name="back_to" value="/preview/manager?tela=qr" />
                <label>{table.photo_path ? "Trocar foto desta mesa" : "Foto própria desta mesa"} (JPG, PNG ou WebP, até 5 MB)
                  <input name="file" type="file" required accept="image/jpeg,image/png,image/webp" style={full} />
                </label>
                <button type="submit" className="pv-btn2">Enviar foto</button>
              </form>
              <form action={deleteTableAction} style={{ marginTop: 12 }}>
                <input type="hidden" name="table_id" value={table.id} />
                <input type="hidden" name="back_to" value="/preview/manager?tela=qr" />
                <button type="submit" className="pv-btn2" style={danger}>
                  Excluir mesa {table.number} (o QR impresso para de valer)</button>
              </form>
            </details>
          </article>;
        })}
    </div>

    <form action={createTableAction} encType="multipart/form-data" className="pv-card"
      style={{ ...grid, marginTop: 14 }}>
      <input type="hidden" name="back_to" value="/preview/manager?tela=qr" />
      <strong>Nova mesa</strong>
      <div style={cols2}>
        <label>Número da mesa
          <input name="number" type="number" min={1} max={9999} required placeholder="1" style={full} />
        </label>
        <label>Rótulo (opcional)
          <input name="label" maxLength={60} placeholder="Ex.: perto da janela" style={full} />
        </label>
        <AreaSelect areas={areas} />
      </div>
      <label>Foto própria da mesa (opcional, JPG/PNG/WebP até 5 MB)
        <input name="file" type="file" accept="image/jpeg,image/png,image/webp" style={full} />
      </label>
      <button type="submit" className="pv-cta" style={{ width: "100%" }}>Adicionar mesa e gerar QR</button>
      <p className="pv-sub" style={{ margin: 0 }}>
        O limite de mesas do plano é conferido no servidor ao salvar.
      </p>
    </form>
  </section>;
}
