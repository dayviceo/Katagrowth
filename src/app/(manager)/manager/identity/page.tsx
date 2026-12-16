// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { templateAllowedByPlan } from "@/lib/plans/limits";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { publicImageUrl } from "@/lib/manager/storage";
import { TYPOGRAPHY_LABELS, TYPOGRAPHY_OPTIONS } from "@/modules/branding/schemas";
import { getTemplatePreviewProduct, getTenantBranding, listTemplates } from "@/modules/branding/service";
import { TemplatePreview } from "@/modules/branding/components/TemplatePreview";
import { Badge, Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveIdentityAction, uploadBannerAction, uploadLogoAction } from "@/app/(manager)/manager/identity/actions";

/**
 * FOOD MANAGER - Identidade visual (Fase 6).
 * Template, cores, tipografia, logo e banner — colunas reais de
 * tenant_branding (0004). O template base (Minimal) vale em qualquer
 * plano; Premium, Fast Food e Natural exigem features.all_templates
 * (Grow/Pro, D2). Logo e banner sobem para o bucket product-images.
 * O Menu público passa a refletir a identidade em até 5 minutos
 * (revalidate do Menu) — ou na hora, pela revalidacao desta acao.
 */

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados inválidos. Confira o template, as cores no formato #rrggbb e a tipografia.",
  template: "Este template não está disponível no seu plano. Suba de plano com o operador da plataforma (DAYVI MASTER) para usá-lo.",
  save: "Não foi possível salvar. Tente de novo.",
  file: "Escolha um arquivo de imagem para enviar.",
  filetype: "O arquivo precisa ser uma imagem (JPG, PNG ou WebP).",
  filesize: "A imagem pode ter no máximo 5 MB.",
  nobucket:
    "O bucket de imagens (product-images) ainda não foi criado no Supabase. Peça ao operador para criar o bucket em Storage (passo documentado no relatório da Fase 4). Nenhuma imagem foi enviada.",
};

function Swatch({ color }: { color: string }) {
  return (
    <span
      className="inline-block h-9 w-9 shrink-0 rounded-full border border-ink-200 shadow-soft ring-2 ring-white"
      style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#e5e5e5" }}
      aria-hidden="true"
    />
  );
}

export default async function IdentityPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  const [branding, templates, plan, previewProduct] = await Promise.all([
    getTenantBranding(client, manager.tenantId),
    listTemplates(client),
    getTenantPlanLimits(client, manager.tenant),
    // Prévia com produto real do restaurante; se a leitura falhar, a
    // Identidade continua editável e a prévia mostra só a marca.
    getTemplatePreviewProduct(client, manager.tenantId, (path) => publicImageUrl(path) || null).catch(
      () => null,
    ),
  ]);
  const activeTemplates = templates.filter((t) => t.is_active);
  const minimalId = activeTemplates.find((t) => t.slug === "minimal")?.id ?? null;
  const currentTemplateId = branding?.template_id ?? minimalId;
  const primary = branding?.primary_color ?? "#292524";
  const secondary = branding?.secondary_color ?? "#A8A29E";
  const typography = branding?.typography ?? "system";
  const logoUrl = branding?.logo_path ? publicImageUrl(branding.logo_path) : "";
  const bannerUrl = branding?.banner_path ? publicImageUrl(branding.banner_path) : "";

  return (
    <div className={`${pageIdentityClass("studio")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="studio"
        title="Identidade visual"
        subtitle={
          <>
            Template, cores, tipografia, logo e banner do cardápio público. Plano atual:{" "}
            {plan.planName ?? "Food Start (padrão)"}
            {plan.source === "fallback-start"
              ? " — seu restaurante ainda não tem um plano associado; valem os limites do Food Start."
              : ""}
          </>
        }
      >
        <a
          href={`/menu/${manager.tenant.slug}`}
          target="_blank"
          rel="noreferrer"
          className="kg-chip border-ink-300 bg-white font-bold text-ink-900"
        >
          Ver cardápio público ↗
        </a>
      </IdentityHeader>

      {/* Prévia da marca: o que o cliente vê no topo do cardápio. */}
      <Card className="overflow-hidden p-0">
        <div className="relative">
          {bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={bannerUrl} alt="Banner atual da marca" className="h-40 w-full object-cover sm:h-48" />
          ) : (
            <div
              aria-hidden="true"
              className="h-40 w-full sm:h-48"
              style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(primary) ? primary : "#292524" }}
            />
          )}
          <span className="kg-badge absolute left-4 top-4 bg-white text-ink-900 shadow-soft">Prévia da marca</span>
        </div>
        <div className="flex flex-wrap items-end gap-4 px-5 pb-5">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="Logo atual" className="-mt-10 h-20 w-20 shrink-0 rounded-full border-4 border-white object-cover shadow-soft" />
          ) : (
            <span aria-hidden="true" className="-mt-10 flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-white bg-ink-900 text-3xl font-extrabold text-white shadow-soft">
              {manager.tenant.name.trim().charAt(0).toUpperCase() || "?"}
            </span>
          )}
          <div className="min-w-0 flex-1 pt-2">
            <p className="break-words text-xl font-extrabold tracking-tight text-ink-950">{manager.tenant.name}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-700">
              <Badge tone="neutral">
                {activeTemplates.find((t) => t.id === currentTemplateId)?.name ?? "Template padrão"}
              </Badge>
              <span>{TYPOGRAPHY_LABELS[typography as keyof typeof TYPOGRAPHY_LABELS] ?? typography}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2 text-sm font-semibold text-ink-700">
            <span className="flex items-center gap-1.5">
              <Swatch color={primary} /> <span className="font-mono uppercase">{primary}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Swatch color={secondary} /> <span className="font-mono uppercase">{secondary}</span>
            </span>
          </div>
        </div>
      </Card>

      {searchParams.saved === "1" && (
        <p className="kg-alert-ok" role="status">Identidade salva. O menu público reflete a mudança em até 5 minutos.</p>
      )}
      {searchParams.error && (
        <p className="kg-alert-error" role="alert">{ERROR_MESSAGES[searchParams.error] ?? "Não foi possível salvar. Tente de novo."}</p>
      )}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">Seu cargo ({manager.role}) é somente leitura. Apenas o dono ou o gerente editam a identidade.</p>
      )}

      <form action={saveIdentityAction}>
        <Card>
          <div className="flex flex-col gap-6">
            <fieldset>
              <legend className="kg-section-title">Template do cardápio</legend>
              <p className="mt-1 text-sm leading-relaxed text-ink-600">
                Cada template tem layout, grade e tratamento de foto próprios. O template Minimal vale em qualquer plano.
                A prévia de cada um usa o nome, a logo, o banner e a cor do seu restaurante
                {previewProduct ? (
                  <>
                    {" "}e um produto real seu: <strong className="font-semibold text-ink-800">{previewProduct.name}</strong>.
                  </>
                ) : (
                  ". A prévia mostra só a sua marca por enquanto — com um produto cadastrado no catálogo, um item real seu aparece nos templates."
                )}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {activeTemplates.map((template) => {
                  const allowed = templateAllowedByPlan(plan.limits, template.slug);
                  const isCurrent = template.id === currentTemplateId;
                  const description = (template.base_config as { description?: string }).description ?? "";
                  return (
                    <label
                      key={template.id}
                      className={`flex flex-col gap-1.5 rounded-2xl border p-4 transition-shadow has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-brand-600/40 ${
                        !allowed || !canWrite ? "cursor-not-allowed border-ink-200 bg-cream-100" : "cursor-pointer border-ink-200 bg-white"
                      }`}
                    >
                      <TemplatePreview
                        slug={template.slug}
                        restaurantName={manager.tenant.name}
                        logoUrl={logoUrl}
                        bannerUrl={bannerUrl}
                        primaryColor={primary}
                        typography={typography}
                        product={previewProduct}
                      />
                      <span className="flex min-h-11 flex-wrap items-center gap-2.5 text-base font-bold text-ink-950">
                        <input
                          type="radio"
                          className="h-5 w-5 shrink-0 accent-brand-600"
                          name="template_id"
                          value={template.id}
                          defaultChecked={isCurrent}
                          disabled={!canWrite || !allowed}
                        />
                        {template.name}
                        {isCurrent && <Badge tone="brand">Atual</Badge>}
                      </span>
                      {description && <span className="text-base leading-relaxed text-ink-700">{description}</span>}
                      {!allowed && (
                        <span className="text-sm font-medium text-ink-700">Disponível nos planos Grow e Pro — seu plano atual não inclui todos os templates.</span>
                      )}
                    </label>
                  );
                })}
              </div>
              {activeTemplates.length === 0 && (
                <p className="mt-3 text-base text-ink-700">Nenhum template ativo cadastrado. Fale com o operador da plataforma.</p>
              )}
            </fieldset>

            <fieldset>
              <legend className="kg-section-title">Cores da marca</legend>
              <p className="mt-1 text-sm leading-relaxed text-ink-600">Use o formato #rrggbb (ex.: #C2410C). Sem cor válida, o menu usa o padrão neutro.</p>
              <div className="mt-3 flex flex-col gap-3">
                <label className="flex flex-wrap items-center gap-2.5 text-base font-semibold text-ink-900">
                  Cor primária
                  <Input name="primary_color" defaultValue={primary} disabled={!canWrite} placeholder="#C2410C" className="w-32 font-mono uppercase" />
                  <Swatch color={primary} />
                </label>
                <label className="flex flex-wrap items-center gap-2.5 text-base font-semibold text-ink-900">
                  Cor secundária
                  <Input name="secondary_color" defaultValue={secondary} disabled={!canWrite} placeholder="#A8A29E" className="w-32 font-mono uppercase" />
                  <Swatch color={secondary} />
                </label>
              </div>
            </fieldset>

            <fieldset>
              <legend className="kg-section-title">Tipografia</legend>
              <div className="mt-3">
                <label className="kg-label">
                  Fonte do cardápio
                  <select
                    name="typography"
                    defaultValue={typography}
                    disabled={!canWrite}
                    className="kg-input w-full max-w-xs"
                  >
                    {TYPOGRAPHY_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {TYPOGRAPHY_LABELS[option]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </fieldset>

            <fieldset>
              <legend className="kg-section-title">Remover imagens atuais</legend>
              <div className="mt-3 flex flex-col gap-1 text-base">
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-medium text-ink-900">
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-600" name="remove_logo" disabled={!canWrite || !branding?.logo_path} />
                  Remover a logo atual
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-medium text-ink-900">
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-600" name="remove_banner" disabled={!canWrite || !branding?.banner_path} />
                  Remover o banner atual
                </label>
              </div>
            </fieldset>

            {canWrite && <Button type="submit" className="self-start">Salvar identidade</Button>}
          </div>
        </Card>
      </form>

      <Card>
        <h2 className="kg-section-title">Logo e banner</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-600">
          JPG, PNG ou WebP, até 5 MB cada. A logo e o banner ficam no bucket product-images e aparecem no cardápio público.
        </p>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-dashed border-ink-300 bg-cream-100 p-4">
            <p className="text-base font-bold text-ink-950">Logo atual</p>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="Logo atual" className="mt-2 h-20 w-20 rounded-full object-cover" />
            ) : (
              <p className="mt-2 text-base text-ink-700">Nenhuma logo enviada.</p>
            )}
            <form action={uploadLogoAction} encType="multipart/form-data" className="mt-3 flex flex-wrap items-center gap-2">
              <Input name="file" type="file" accept="image/*" required disabled={!canWrite} className="w-full min-w-0 flex-1 basis-48" />
              <Button type="submit" variant="secondary" disabled={!canWrite}>
                Enviar logo
              </Button>
            </form>
          </div>
          <div className="rounded-2xl border border-dashed border-ink-300 bg-cream-100 p-4">
            <p className="text-base font-bold text-ink-950">Banner atual</p>
            {bannerUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={bannerUrl} alt="Banner atual" className="mt-2 h-28 w-full max-w-md rounded-2xl object-cover shadow-soft" />
            ) : (
              <p className="mt-2 text-base text-ink-700">Nenhum banner enviado.</p>
            )}
            <form action={uploadBannerAction} encType="multipart/form-data" className="mt-3 flex flex-wrap items-center gap-2">
              <Input name="file" type="file" accept="image/*" required disabled={!canWrite} className="w-full min-w-0 flex-1 basis-48" />
              <Button type="submit" variant="secondary" disabled={!canWrite}>
                Enviar banner
              </Button>
            </form>
          </div>
        </div>
      </Card>
    </div>
  );
}
