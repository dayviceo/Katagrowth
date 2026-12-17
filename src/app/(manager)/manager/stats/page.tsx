// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { countBy, listRecentDomainEvents } from "@/modules/analytics/service";
import { countTenantRows } from "@/lib/manager/limits";
import { listCategories, listProducts } from "@/modules/catalog/service";
import { Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

/**
 * FOOD MANAGER - Estatísticas basicas (Fase 4, defensiva desde o
 * vídeo de 2026-12-15: consulta que falha vira aviso, nunca tela de
 * erro; causa raiz era grant faltando, migration 0018).
 * Receita/resultado vivem no Financeiro — aqui só contagens, para
 * não duplicar números divergentes.
 */
const EVENT_LABELS: Record<string, string> = {
  novo_lead: "Novo interessado", novo_cliente: "Novo cliente",
  pagamento_confirmado: "Pagamento confirmado", briefing_enviado: "Informações enviadas",
  personalizacao_concluida: "Personalização concluída", previa_aprovada: "Prévia aprovada",
  site_publicado: "Cardápio publicado", novo_pedido: "Novo pedido",
  pagamento_atrasado: "Pagamento atrasado", cancelamento: "Cancelamento",
  erro_operacional: "Problema na operação",
};

export default async function StatsPage() {
  const manager = await requireManager();
  const client = createSessionClient();
  const warnings: string[] = [];
  const settled = await Promise.allSettled([
    listCategories(client, manager.tenantId),
    listProducts(client, manager.tenantId),
    countTenantRows(client, "product_images", manager.tenantId),
    countTenantRows(client, "addon_groups", manager.tenantId),
    listRecentDomainEvents(client, 100),
  ]);
  const pick = <T,>(i: number, fallback: T, label: string): T => {
    const r = settled[i];
    if (r.status === "fulfilled") return r.value as T;
    warnings.push(label);
    return fallback;
  };
  const categories = pick<Awaited<ReturnType<typeof listCategories>>>(0, [], "Não foi possível carregar as categorias.");
  const products = pick<Awaited<ReturnType<typeof listProducts>>>(1, [], "Não foi possível carregar os produtos.");
  const imageCount = pick<number>(2, 0, "Não foi possível contar as imagens.");
  const addonGroupCount = pick<number>(3, 0, "Não foi possível contar os grupos de adicionais.");
  const events = pick<Awaited<ReturnType<typeof listRecentDomainEvents>>>(
    4, [], "Parte dos números está indisponível agora.",
  );
  const productsByCategory = countBy(products, "category_id");
  const availableCount = products.filter((p) => p.is_available).length;
  const featuredCount = products.filter((p) => p.is_featured).length;
  const eventsByType = countBy(
    events.filter((e) => e.tenant_id === manager.tenantId),
    "type",
  );
  const maxCategoryCount = Math.max(1, ...categories.map((c) => productsByCategory[c.id] ?? 0));
  const maxEventCount = Math.max(1, ...Object.values(eventsByType));

  return (
    <div className={`${pageIdentityClass("analysis")} flex flex-col gap-5 tabular-nums`}>
      <IdentityHeader
        identity="analysis"
        title="Estatísticas"
        subtitle={
          <>
            Contagens do catálogo. Receita e resultado ficam no{" "}
            <Link href="/manager/finance" className="font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">Financeiro</Link>.
          </>
        }
      >
        <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{products.length} produto(s)</span>
      </IdentityHeader>

      {warnings.map((w) => (
        <p key={w} className="kg-alert-warn" role="alert">{w} O restante da página continua utilizável.</p>
      ))}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 [&_.kg-card]:p-4 sm:[&_.kg-card]:p-5">
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Categorias</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-[var(--kg-text)]">{categories.length}</p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Produtos</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-[var(--kg-text)]">{products.length}</p>
          <p className="mt-1 text-sm text-[var(--kg-muted)]">
            {availableCount} disponíveis · {featuredCount} em destaque
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Imagens</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-[var(--kg-text)]">{imageCount}</p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Grupos de adicionais</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-[var(--kg-text)]">{addonGroupCount}</p>
        </Card>
      </div>

      <Card>
        <h2 className="kg-section-title">Produtos por categoria</h2>
        {products.length === 0 ? (
          <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">Nenhum produto cadastrado ainda. Cadastre produtos no Cardápio para ver a distribuição por categoria aqui.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3 text-base">
            {categories.map((c) => {
              const count = productsByCategory[c.id] ?? 0;
              return (
                <li key={c.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 break-words font-semibold text-[var(--kg-text)]">{c.name}</span>
                    <span className="text-lg font-extrabold tabular-nums text-[var(--kg-text)]">{count}</span>
                  </div>
                  <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[var(--kg-surface-2)]" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-[var(--kg-chart)]"
                      style={{ width: `${Math.round((count / maxCategoryCount) * 100)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="kg-section-title">Acontecimentos recentes</h2>
        {Object.keys(eventsByType).length === 0 ? (
          <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">Nenhum acontecimento registrado para este restaurante ainda.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3 text-base">
            {Object.entries(eventsByType).map(([type, count]) => (
              <li key={type}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-words text-base font-semibold text-[var(--kg-text)]">{EVENT_LABELS[type] ?? "Registro da operação"}</span>
                  <span className="text-lg font-extrabold tabular-nums text-[var(--kg-text)]">{count}</span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[var(--kg-surface-2)]" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-[var(--kg-active-bg)]"
                    style={{ width: `${Math.round((count / maxEventCount) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-sm text-[var(--kg-muted)]">
          Pedidos, ticket médio e produtos mais vendidos:{" "}
          <Link href="/manager/finance" className="font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">abrir o Financeiro</Link>.
        </p>
      </Card>
    </div>
  );
}
