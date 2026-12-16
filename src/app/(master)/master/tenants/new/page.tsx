// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createTenantAction } from "@/app/(master)/master/tenants/actions";
import { Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados inválidos: o nome precisa de ao menos 2 caracteres e o slug só aceita letras minúsculas, números e hífen.",
  save: "Não foi possível criar o cliente. Verifique se o slug já existe.",
};

/**
 * DAYVI MASTER - novo cliente (Fase 3).
 * Cria apenas o tenant. Não cria assinatura, não cobra nada e não libera
 * acesso pago: o status inicial 'trial' e o default do banco (0002) e
 * sera reconciliado com D3 (sem trial) na Fase 8.
 */
export default function NewTenantPage({ searchParams }: { searchParams: { error?: string } }) {
  const errorMessage = searchParams.error ? ERROR_MESSAGES[searchParams.error] : null;
  return (
    <div className={`${pageIdentityClass("platform")} flex flex-col gap-4`}>
      <IdentityHeader
        identity="platform"
        title="Novo cliente"
        subtitle="Cadastra o restaurante na plataforma. Assinatura e cobrança são passos separados, tratados depois."
      />

      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}

      <Card className="max-w-2xl border-l-4 border-l-brand-800">
        <form action={createTenantAction} className="flex flex-col gap-4">
          <label className="kg-label">
            Nome do restaurante
            <Input name="name" required minLength={2} maxLength={120} placeholder="Ex.: Cantina do Zé" />
          </label>
          <label className="kg-label">
            Slug (subdomínio)
            <Input name="slug" required minLength={2} maxLength={63} pattern="[a-z0-9][a-z0-9-]*" placeholder="ex.: cantina-do-ze" />
            <span className="text-xs font-normal leading-relaxed text-ink-500">
              O cardápio ficará em{" "}
              <span className="rounded-md bg-ink-950 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                slug.katagrowth.com.br
              </span>
              . Só letras minúsculas, números e hífen.
            </span>
          </label>
          <div>
            <Button type="submit">Criar cliente</Button>
          </div>
        </form>
        <p className="kg-alert-warn mt-5 text-xs leading-relaxed">
          O cliente nasce com status &apos;trial&apos; (default do banco). Isso
          não e um período gratuito de uso (D3: sem trial): a assinatura e o
          pagamento serão tratados na Fase 8, com confirmação somente por
          webhook Asaas validado.
        </p>
      </Card>
    </div>
  );
}
