"use client";

/**
 * Escolha discreta e nao bloqueante no cardapio: continuar como
 * convidado (padrao, pedido igual) ou entrar/criar conta opcional.
 * Logado: mostra o nome, pre-preenche o checkout a partir do perfil
 * da conta (customer_profiles) gravando no perfil do aparelho que o
 * OrderCart ja usa, e permite sair.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  CUSTOMER_PROFILE_KEY,
  parseCustomerProfile,
  serializeCustomerProfile,
} from "@/modules/orders/customer";
import { signOutCustomer } from "@/app/cliente/actions";

export function CustomerAccountBar({ tenantSlug }: { tenantSlug: string }) {
  const [name, setName] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const menuPath = `/menu/${tenantSlug}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (cancelled) return;
        if (!user) {
          setChecked(true);
          return;
        }
        const { data: profile } = await supabase
          .from("customer_profiles")
          .select("name, phone, address, reference")
          .eq("user_id", user.id)
          .maybeSingle();
        if (cancelled) return;
        const accountName =
          profile?.name ??
          (user.user_metadata?.name as string | undefined) ??
          user.email ??
          "Cliente";
        setName(accountName);
        // Pre-preenchimento: perfil da conta completa o do aparelho
        // sem apagar o que o cliente ja digitou neste aparelho.
        const saved = parseCustomerProfile(window.localStorage.getItem(CUSTOMER_PROFILE_KEY));
        window.localStorage.setItem(
          CUSTOMER_PROFILE_KEY,
          serializeCustomerProfile({
            name: saved?.name || profile?.name || accountName,
            phone: saved?.phone || profile?.phone || "",
            address: saved?.address || profile?.address || "",
            reference: saved?.reference || profile?.reference || "",
          }),
        );
      } catch {
        /* sem sessao/configuracao: segue como convidado */
      } finally {
        if (!cancelled) setChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!checked) return null;

  if (name) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-sm">
        <span>
          Ola, <strong>{name}</strong> — seu checkout ja vem preenchido.
        </span>
        <form action={signOutCustomer}>
          <input type="hidden" name="next" value={menuPath} />
          <button type="submit" className="font-semibold underline underline-offset-4">
            Sair da conta
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-sm">
      <span className="text-neutral-600">Pedindo como convidado — conta e opcional.</span>
      <span className="flex gap-3">
        <Link
          href={`/cliente/login?next=${encodeURIComponent(menuPath)}`}
          className="font-semibold underline underline-offset-4"
        >
          Entrar
        </Link>
        <Link
          href={`/cliente/cadastro?next=${encodeURIComponent(menuPath)}`}
          className="font-semibold underline underline-offset-4"
        >
          Criar conta
        </Link>
      </span>
    </div>
  );
}
