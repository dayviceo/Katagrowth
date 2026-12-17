// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { templateAllowedByPlan } from "@/lib/plans/limits";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { publicImageUrl } from "@/lib/manager/storage";
import { TYPOGRAPHY_LABELS, TYPOGRAPHY_OPTIONS } from "@/modules/branding/schemas";
import { getTemplatePreviewProduct, getTenantBranding, listTemplates } from "@/modules/branding/service";
import { TemplatePreview } from "@/modules/branding/components/TemplatePreview";
import { ImageUploadField } from "@/modules/branding/components/ImageUploadField";
import { templateDescriptionPtBr } from "@/modules/branding/preview";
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
 * (Grow/Pro, D2). Logo e banner aparecem no topo do cardápio público.
 * O Menu público passa a refletir a identidade em até 5 minutos
 * (revalidate do Menu) — ou na hora, pela revalidação desta ação.
 */

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados inválidos. Confira o modelo escolhido, as cores e a letra do cardápio.",
  template: "Este modelo não está disponível no seu plano. Fale com a equipe da plataforma para subir de plano e usá-lo.",
  save: "Não foi possível salvar. Tente de novo.",
  file: "Escolha um arquivo de imagem para enviar.",
  filetype: "O arquivo precisa ser uma imagem (JPG, PNG ou WebP).",
  filesize: "A imagem pode ter no máximo 5 MB.",
  upload:
    "Não foi possível enviar a imagem agora. Nenhuma imagem foi enviada — tente de novo em alguns instantes.",
};

function Swatch({ color, compact = false }: { color: string; compact?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full border border-[var(--kg-border)] shadow-soft ring-2 ring-white ${
        compact ? "h-6 w-6 sm:h-9 sm:w-9" : "h-9 w-9"
      }`}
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
            Modelo, cores, logo e banner. Plano:{" "}
            {plan.planName ?? "Food Start (padrão)"}
            {plan.source === "fallback-start"
              ? " (limites do Food Start)"
              : ""}
          </>
        }
      >
        <a
          href={`/menu/${manager.tenant.slug}`}
          target="_blank"
          rel="noreferrer"
          className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface)] font-bold text-[var(--kg-text)]"
        >
          Ver cardápio público ↗
        </a>
      </IdentityHeader>

      {/* Prévia da marca: o que o cliente vê no topo do cardápio. */}
      <Card className="kg-rise kg-rise-1 overflow-hidden p-0">
        <div className="relative">
          {bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={bannerUrl} alt="Banner atual da marca" className="h-28 w-full object-cover sm:h-48" />
          ) : (
            <div
              aria-hidden="true"
              className="h-28 w-full sm:h-48"
              style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(primary) ? primary : "#292524" }}
            />
          )}
          <span className="kg-badge absolute left-4 top-4 bg-[var(--kg-surface)] text-[var(--kg-text)] shadow-soft">Prévia da marca</span>
        </div>
        {/* Linhas próprias no celular: nome nunca divide a linha com as
            cores (era espremido e quebrava por sílaba); selo, tipografia
            e códigos descem inteiros, sem sobreposição. */}
        <div className="px-4 pb-4 sm:px-5 sm:pb-5" data-brand-preview>
          <div className="flex items-end gap-3 sm:gap-4">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="Logo atual" className="-mt-8 h-14 w-14 shrink-0 rounded-full border-4 border-[var(--kg-surface)] object-cover shadow-soft sm:-mt-10 sm:h-20 sm:w-20" />
            ) : (
              <span aria-hidden="true" className="-mt-8 flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-4 border-[var(--kg-surface)] kg-active text-2xl font-extrabold shadow-soft sm:-mt-10 sm:h-20 sm:w-20 sm:text-3xl">
                {manager.tenant.name.trim().charAt(0).toUpperCase() || "?"}
              </span>
            )}
            <p
              data-brand-preview-name
              className="min-w-0 flex-1 pb-0.5 text-xl font-extrabold leading-tight tracking-tight text-[var(--kg-text)] [overflow-wrap:normal] [word-break:normal]"
            >
              {manager.tenant.name}
            </p>
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-sm text-[var(--kg-muted)]">
            <Badge tone="neutral" className="shrink-0 whitespace-nowrap [overflow-wrap:normal]">
              {activeTemplates.find((t) => t.id === currentTemplateId)?.name ?? "Modelo padrão"}
            </Badge>
            <span className="min-w-0">{TYPOGRAPHY_LABELS[typography as keyof typeof TYPOGRAPHY_LABELS] ?? typography}</span>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-[var(--kg-muted)]">
            <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
              <Swatch color={primary} compact /> <span className="font-mono uppercase">{primary}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
              <Swatch color={secondary} compact /> <span className="font-mono uppercase">{secondary}</span>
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
        <p className="kg-alert-warn" role="alert">Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura. Apenas o dono ou o gerente editam a identidade.</p>
      )}

      <form action={saveIdentityAction}>
        <Card className="kg-rise kg-rise-2">
          <div className="flex flex-col gap-6">
            <fieldset>
              <legend className="kg-section-title">Modelo do cardápio</legend>
              <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
                Minimal vale em qualquer plano. A prévia usa nome, logo, banner e cor do seu restaurante
                {previewProduct ? (
                  <>
                    {" "}e um produto real seu: <strong className="font-semibold text-[var(--kg-text)]">{previewProduct.name}</strong>.
                  </>
                ) : (
                  ". Sem produto cadastrado, a prévia mostra só a sua marca."
                )}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {activeTemplates.map((template) => {
                  const allowed = templateAllowedByPlan(plan.limits, template.slug);
                  const isCurrent = template.id === currentTemplateId;
                  const description = templateDescriptionPtBr(
                    (template.base_config as { description?: string }).description ?? "",
                  );
                  return (
                    <label
                      key={template.id}
                      className={`flex flex-col gap-2 rounded-2xl border p-3 transition-shadow has-[:checked]:border-[var(--kg-active-bg)] has-[:checked]:bg-[var(--kg-surface-2)] has-[:checked]:ring-2 has-[:checked]:ring-[var(--kg-active-bg)] sm:gap-2.5 sm:p-4 ${
                        !allowed || !canWrite ? "cursor-not-allowed border-[var(--kg-border)] bg-[var(--kg-surface-2)]" : "cursor-pointer border-[var(--kg-border)] bg-[var(--kg-surface)]"
                      }`}
                    >
                      {/* Radio, nome, selo Atual e descrição juntos no topo;
                          a miniatura compacta vem logo abaixo. */}
                      <span className="block">
                        <span className="flex min-h-11 flex-wrap items-center gap-2.5 text-base font-bold text-[var(--kg-text)]">
                          <input
                            type="radio"
                            className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]"
                            name="template_id"
                            value={template.id}
                            defaultChecked={isCurrent}
                            disabled={!canWrite || !allowed}
                          />
                          {template.name}
                          {isCurrent && <Badge tone="brand">Atual</Badge>}
                        </span>
                        {description && (
                          <span className="block pl-[30px] text-sm leading-snug text-[var(--kg-muted)] sm:text-base sm:leading-relaxed">{description}</span>
                        )}
                        {!allowed && (
                          <span className="mt-1 block pl-[30px] text-sm font-medium leading-snug text-[var(--kg-muted)]">Disponível nos planos Grow e Pro — seu plano atual não inclui todos os templates.</span>
                        )}
                      </span>
                      <TemplatePreview
                        slug={template.slug}
                        restaurantName={manager.tenant.name}
                        logoUrl={logoUrl}
                        bannerUrl={bannerUrl}
                        primaryColor={primary}
                        typography={typography}
                        product={previewProduct}
                      />
                    </label>
                  );
                })}
              </div>
              {activeTemplates.length === 0 && (
                <p className="kg-empty mt-3">Nenhum modelo ativo cadastrado. Fale com a equipe da plataforma para liberar modelos de cardápio.</p>
              )}
            </fieldset>

            <fieldset>
              <legend className="kg-section-title">Cores da marca</legend>
              <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">Use o formato #rrggbb (ex.: #C2410C). Sem cor válida, o menu usa o padrão neutro.</p>
              <div className="mt-3 flex flex-col gap-4">
                <label className="flex w-full min-w-0 flex-col gap-1.5 text-base font-semibold text-[var(--kg-text)] sm:max-w-sm">
                  Cor primária
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Input name="primary_color" defaultValue={primary} disabled={!canWrite} placeholder="#C2410C" className="min-w-0 flex-1 font-mono uppercase" />
                    <Swatch color={primary} />
                  </span>
                </label>
                <label className="flex w-full min-w-0 flex-col gap-1.5 text-base font-semibold text-[var(--kg-text)] sm:max-w-sm">
                  Cor secundária
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Input name="secondary_color" defaultValue={secondary} disabled={!canWrite} placeholder="#A8A29E" className="min-w-0 flex-1 font-mono uppercase" />
                    <Swatch color={secondary} />
                  </span>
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
                    className="kg-input w-full sm:max-w-xs"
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
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-medium text-[var(--kg-text)]">
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="remove_logo" disabled={!canWrite || !branding?.logo_path} />
                  Remover a logo atual
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-medium text-[var(--kg-text)]">
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="remove_banner" disabled={!canWrite || !branding?.banner_path} />
                  Remover o banner atual
                </label>
              </div>
            </fieldset>

            {canWrite && (
              <Button type="submit" pendingLabel="Salvando…" className="w-full sm:w-auto sm:self-start">
                Salvar identidade
              </Button>
            )}
          </div>
        </Card>
      </form>

      <Card className="kg-rise kg-rise-3">
        <h2 className="kg-section-title">Logo e banner</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
          A logo e o banner aparecem no topo do seu cardápio público. Envie imagens em JPG, PNG ou WebP, até 5 MB cada.
        </p>
        <div className="mt-4 grid gap-5 md:grid-cols-2 md:gap-0">
          <div className="border-t border-[var(--kg-border)] pt-4 md:border-t-0 md:pt-0">
            <p className="text-base font-bold text-[var(--kg-text)]">Logo atual</p>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="Logo atual" className="mt-2 h-16 w-16 rounded-full border border-[var(--kg-border)] object-cover sm:h-20 sm:w-20" />
            ) : (
              <p className="mt-2 text-base text-[var(--kg-muted)]">Nenhuma logo enviada.</p>
            )}
            <form action={uploadLogoAction} encType="multipart/form-data" className="mt-3 flex flex-col gap-3">
              <ImageUploadField id="logo-file" ariaLabel="Escolher imagem da logo" disabled={!canWrite} />
              <Button type="submit" pendingLabel="Enviando…" disabled={!canWrite} className="w-full sm:w-auto sm:self-start">
                Enviar logo
              </Button>
            </form>
          </div>
          <div className="border-t border-[var(--kg-border)] pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
            <p className="text-base font-bold text-[var(--kg-text)]">Banner atual</p>
            {bannerUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={bannerUrl} alt="Banner atual" className="mt-2 h-24 w-full max-w-md rounded-2xl object-cover shadow-soft sm:h-28" />
            ) : (
              <p className="mt-2 text-base text-[var(--kg-muted)]">Nenhum banner enviado.</p>
            )}
            <form action={uploadBannerAction} encType="multipart/form-data" className="mt-3 flex flex-col gap-3">
              <ImageUploadField id="banner-file" ariaLabel="Escolher imagem do banner" disabled={!canWrite} />
              <Button type="submit" pendingLabel="Enviando…" disabled={!canWrite} className="w-full sm:w-auto sm:self-start">
                Enviar banner
              </Button>
            </form>
          </div>
        </div>
      </Card>
    </div>
  );
}
