// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { templateAllowedByPlan } from "@/lib/plans/limits";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { publicImageUrl } from "@/lib/manager/storage";
import { TYPOGRAPHY_LABELS, TYPOGRAPHY_OPTIONS } from "@/modules/branding/schemas";
import { getTenantBranding, listTemplates } from "@/modules/branding/service";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveIdentityAction, uploadBannerAction, uploadLogoAction } from "@/app/(manager)/manager/identity/actions";

/**
 * FOOD MANAGER - Identidade visual (Fase 6).
 * Template, cores, tipografia, logo e banner — colunas reais de
 * tenant_branding (0004). O template base (Minimal) vale em qualquer
 * plano; Premium, Fast Food e Natural exigem features.all_templates
 * (Grow/Pro, D2). Logo e banner sobem para o bucket product-images.
 * O Menu publico passa a refletir a identidade em ate 5 minutos
 * (revalidate do Menu) — ou na hora, pela revalidacao desta acao.
 */

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados invalidos. Confira o template, as cores no formato #rrggbb e a tipografia.",
  template: "Este template nao esta disponivel no seu plano. Suba de plano com o operador da plataforma (DAYVI MASTER) para usa-lo.",
  save: "Nao foi possivel salvar. Tente de novo.",
  file: "Escolha um arquivo de imagem para enviar.",
  filetype: "O arquivo precisa ser uma imagem (JPG, PNG ou WebP).",
  filesize: "A imagem pode ter no maximo 5 MB.",
  nobucket:
    "O bucket de imagens (product-images) ainda nao foi criado no Supabase. Pecao ao operador para criar o bucket em Storage (passo documentado no relatorio da Fase 4). Nenhuma imagem foi enviada.",
};

function Swatch({ color }: { color: string }) {
  return (
    <span
      className="inline-block h-6 w-6 shrink-0 rounded border border-neutral-300"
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
  const [branding, templates, plan] = await Promise.all([
    getTenantBranding(client, manager.tenantId),
    listTemplates(client),
    getTenantPlanLimits(client, manager.tenant),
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Identidade visual</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Template, cores, tipografia, logo e banner do cardapio publico.
        </p>
        <p className="mt-1 text-sm text-neutral-600">
          Plano atual: {plan.planName ?? "Food Start (padrao)"}
          {plan.source === "fallback-start" ? " — seu restaurante ainda nao tem um plano associado; valem os limites do Food Start." : ""}
          {" "}Veja o resultado em{" "}
          <a href={`/menu/${manager.tenant.slug}`} target="_blank" rel="noreferrer" className="font-semibold underline">
            /menu/{manager.tenant.slug}
          </a>
          .
        </p>
      </div>

      {searchParams.saved === "1" && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">Identidade salva. O menu publico reflete a mudanca em ate 5 minutos.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{ERROR_MESSAGES[searchParams.error] ?? "Nao foi possivel salvar. Tente de novo."}</p>
        </Card>
      )}
      {!canWrite && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">Seu cargo ({manager.role}) e somente leitura. Apenas o dono ou o gerente editam a identidade.</p>
        </Card>
      )}

      <form action={saveIdentityAction}>
        <Card>
          <div className="flex flex-col gap-6">
            <fieldset>
              <legend className="font-semibold">Template do cardapio</legend>
              <p className="mt-1 text-xs text-neutral-500">
                Cada template tem layout, grade e tratamento de foto proprios. O template Minimal vale em qualquer plano.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {activeTemplates.map((template) => {
                  const allowed = templateAllowedByPlan(plan.limits, template.slug);
                  const description = (template.base_config as { description?: string }).description ?? "";
                  return (
                    <label
                      key={template.id}
                      className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-3 ${
                        !allowed || !canWrite ? "border-neutral-200 bg-neutral-50 opacity-70" : "border-neutral-300"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <input
                          type="radio"
                          name="template_id"
                          value={template.id}
                          defaultChecked={template.id === currentTemplateId}
                          disabled={!canWrite || !allowed}
                        />
                        {template.name}
                      </span>
                      {description && <span className="text-sm text-neutral-600">{description}</span>}
                      {!allowed && (
                        <span className="text-xs text-neutral-500">Disponivel nos planos Grow e Pro — seu plano atual nao inclui todos os templates.</span>
                      )}
                    </label>
                  );
                })}
              </div>
              {activeTemplates.length === 0 && (
                <p className="mt-3 text-sm text-neutral-600">Nenhum template ativo cadastrado. Fale com o operador da plataforma.</p>
              )}
            </fieldset>

            <fieldset>
              <legend className="font-semibold">Cores da marca</legend>
              <p className="mt-1 text-xs text-neutral-500">Use o formato #rrggbb (ex.: #C2410C). Sem cor valida, o menu usa o padrao neutro.</p>
              <div className="mt-3 flex flex-col gap-3">
                <label className="flex items-center gap-2 text-sm font-medium">
                  Cor primaria
                  <Input name="primary_color" defaultValue={primary} disabled={!canWrite} placeholder="#C2410C" className="w-32" />
                  <Swatch color={primary} />
                </label>
                <label className="flex items-center gap-2 text-sm font-medium">
                  Cor secundaria
                  <Input name="secondary_color" defaultValue={secondary} disabled={!canWrite} placeholder="#A8A29E" className="w-32" />
                  <Swatch color={secondary} />
                </label>
              </div>
            </fieldset>

            <fieldset>
              <legend className="font-semibold">Tipografia</legend>
              <div className="mt-3">
                <label className="flex flex-col gap-1 text-sm font-medium">
                  Fonte do cardapio
                  <select
                    name="typography"
                    defaultValue={typography}
                    disabled={!canWrite}
                    className="w-full max-w-xs rounded-md border border-neutral-300 px-3 py-2 text-sm"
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
              <legend className="font-semibold">Remover imagens atuais</legend>
              <div className="mt-3 flex flex-col gap-2 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="remove_logo" disabled={!canWrite || !branding?.logo_path} />
                  Remover a logo atual
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="remove_banner" disabled={!canWrite || !branding?.banner_path} />
                  Remover o banner atual
                </label>
              </div>
            </fieldset>

            {canWrite && <Button type="submit" className="self-start">Salvar identidade</Button>}
          </div>
        </Card>
      </form>

      <Card>
        <h2 className="font-semibold">Logo e banner</h2>
        <p className="mt-1 text-xs text-neutral-500">
          JPG, PNG ou WebP, ate 5 MB cada. A logo e o banner ficam no bucket product-images e aparecem no cardapio publico.
        </p>
        <div className="mt-4 flex flex-col gap-6">
          <div>
            <p className="text-sm font-medium">Logo atual</p>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="Logo atual" className="mt-2 h-20 w-20 rounded-full object-cover" />
            ) : (
              <p className="mt-2 text-sm text-neutral-600">Nenhuma logo enviada.</p>
            )}
            <form action={uploadLogoAction} encType="multipart/form-data" className="mt-3 flex flex-wrap items-center gap-2">
              <Input name="file" type="file" accept="image/*" required disabled={!canWrite} className="max-w-xs" />
              <Button type="submit" variant="secondary" disabled={!canWrite}>
                Enviar logo
              </Button>
            </form>
          </div>
          <div>
            <p className="text-sm font-medium">Banner atual</p>
            {bannerUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={bannerUrl} alt="Banner atual" className="mt-2 h-24 w-full max-w-md rounded-lg object-cover" />
            ) : (
              <p className="mt-2 text-sm text-neutral-600">Nenhum banner enviado.</p>
            )}
            <form action={uploadBannerAction} encType="multipart/form-data" className="mt-3 flex flex-wrap items-center gap-2">
              <Input name="file" type="file" accept="image/*" required disabled={!canWrite} className="max-w-xs" />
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
