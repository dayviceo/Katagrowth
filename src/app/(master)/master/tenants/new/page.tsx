// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createTenantAction } from "@/app/(master)/master/tenants/actions";
import { Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados inválidos: o nome precisa de ao menos 2 caracteres e o endereço do cardápio só aceita letras minúsculas, números e hífen.",
  save: "Não foi possível criar o cliente. Verifique se esse endereço de cardápio já existe.",
};

/**
 * DAYVI MASTER - novo cliente (Fase 3).
 * Cria apenas o tenant. Não cria assinatura, não cobra nada e não libera
 * acesso pago: o status inicial 'trial' e o default do banco (0002) e
 * será reconciliado com D3 (sem trial) na Fase 8.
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

      <Card className="kg-rise kg-rise-1 max-w-2xl shadow-[var(--kg-shadow-lg)] sm:p-6">
        <form action={createTenantAction} className="flex flex-col gap-4">
          <label className="kg-label">
            Nome do restaurante
            <Input name="name" required minLength={2} maxLength={120} placeholder="Ex.: Cantina do Zé" />
          </label>
          <label className="kg-label">
            Endereço do cardápio (subdomínio)
            <Input name="slug" required minLength={2} maxLength={63} pattern="[a-z0-9][a-z0-9-]*" placeholder="ex.: cantina-do-ze" />
            <span className="text-sm font-normal leading-relaxed text-[var(--kg-muted)]">
              O cardápio ficará em{" "}
              <span className="break-all rounded-md border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-2 py-0.5 font-mono text-sm font-semibold text-[var(--kg-text)]">
                seu-restaurante.katagrowth.com.br
              </span>
              . Só letras minúsculas, números e hífen.
            </span>
          </label>
          <div>
            <Button type="submit" className="min-h-12 w-full text-base sm:w-auto">Criar cliente</Button>
          </div>
        </form>
        <p className="kg-alert-warn mt-5">
          O cliente começa em período de teste no cadastro, sem período
          gratuito de uso: a assinatura e o pagamento são confirmados pela
          equipe da plataforma, nunca por esta tela.
        </p>
      </Card>
    </div>
  );
}
