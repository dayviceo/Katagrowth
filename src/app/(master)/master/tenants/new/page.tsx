// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createTenantAction } from "@/app/(master)/master/tenants/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados invalidos: o nome precisa de ao menos 2 caracteres e o slug so aceita letras minusculas, numeros e hifen.",
  save: "Nao foi possivel criar o cliente. Verifique se o slug ja existe.",
};

/**
 * DAYVI MASTER - novo cliente (Fase 3).
 * Cria apenas o tenant. Nao cria assinatura, nao cobra nada e nao libera
 * acesso pago: o status inicial 'trial' e o default do banco (0002) e
 * sera reconciliado com D3 (sem trial) na Fase 8.
 */
export default function NewTenantPage({ searchParams }: { searchParams: { error?: string } }) {
  const errorMessage = searchParams.error ? ERROR_MESSAGES[searchParams.error] : null;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="kg-title">Novo cliente</h1>
        <p className="mt-1 text-sm text-ink-600">Cadastra o restaurante na plataforma.</p>
      </div>

      {errorMessage && (
        <Card className="border-red-200 bg-red-50">
          <p className="text-sm text-red-900">{errorMessage}</p>
        </Card>
      )}

      <Card>
        <form action={createTenantAction} className="flex flex-col gap-4">
          <label className="kg-label">
            Nome do restaurante
            <Input name="name" required minLength={2} maxLength={120} placeholder="Ex.: Cantina do Zé" />
          </label>
          <label className="kg-label">
            Slug (subdominio)
            <Input name="slug" required minLength={2} maxLength={63} pattern="[a-z0-9][a-z0-9-]*" placeholder="ex.: cantina-do-ze" />
            <span className="text-xs font-normal text-ink-500">
              O cardapio ficara em slug.katagrowth.com.br. So letras minusculas, numeros e hifen.
            </span>
          </label>
          <div>
            <Button type="submit">Criar cliente</Button>
          </div>
        </form>
        <p className="mt-4 text-xs leading-relaxed text-ink-500">
          O cliente nasce com status &apos;trial&apos; (default do banco). Isso
          nao e um periodo gratuito de uso (D3: sem trial): a assinatura e o
          pagamento serao tratados na Fase 8, com confirmacao somente por
          webhook Asaas validado.
        </p>
      </Card>
    </div>
  );
}
