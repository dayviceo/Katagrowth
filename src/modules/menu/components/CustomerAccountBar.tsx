"use client";

/**
 * Escolha discreta e não bloqueante no cardápio: continuar como
 * convidado (padrão, pedido igual) ou entrar/criar conta opcional.
 * Logado: mostra o nome, pré-preenche o checkout a partir do perfil
 * da conta (customer_profiles) gravando no perfil do aparelho que o
 * OrderCart já usa, e permite sair. `tone="dark"` acompanha o
 * template Premium (fundo escuro).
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

export function CustomerAccountBar({ tenantSlug, tone = "light" }: { tenantSlug: string; tone?: "light" | "dark" }) {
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
        // Pré-preenchimento: perfil da conta completa o do aparelho
        // sem apagar o que o cliente já digitou neste aparelho.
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
        /* sem sessão/configuração: segue como convidado */
      } finally {
        if (!cancelled) setChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!checked) return null;

  const dark = tone === "dark";
  const shell = dark
    ? "border-b border-ink-700 bg-ink-950 text-ink-100"
    : "border-b border-ink-200 bg-white text-ink-800";
  const linkClass = dark
    ? "inline-flex min-h-11 items-center rounded-full border border-ink-600 bg-ink-900 px-3.5 py-1 font-bold text-white transition-colors hover:bg-ink-800"
    : "inline-flex min-h-11 items-center rounded-full border border-ink-300 bg-white px-3.5 py-1 font-bold text-ink-800 transition-colors hover:border-[var(--menu-primary-strong,#146c3e)] hover:text-[var(--menu-primary-strong,#146c3e)]";

  if (name) {
    return (
      <div className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-1.5 text-sm ${shell}`}>
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--menu-primary-strong,#146c3e)] text-sm font-extrabold text-white" aria-hidden="true">
            {name.trim().charAt(0).toUpperCase() || "C"}
          </span>
          <span className="min-w-0 break-words">
            Olá, <strong className="break-all">{name}</strong>
          </span>
        </span>
        <form action={signOutCustomer}>
          <input type="hidden" name="next" value={menuPath} />
          <button type="submit" className={linkClass}>
            Sair da conta
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-1.5 text-sm ${shell}`}>
      <span className={dark ? "text-ink-100" : "text-ink-700"}>
        Convidado · conta opcional
      </span>
      <span className="flex shrink-0 gap-2">
        <Link href={`/cliente/login?next=${encodeURIComponent(menuPath)}`} className={linkClass}>
          Entrar
        </Link>
        <Link href={`/cliente/cadastro?next=${encodeURIComponent(menuPath)}`} className={linkClass}>
          Criar conta
        </Link>
      </span>
    </div>
  );
}
