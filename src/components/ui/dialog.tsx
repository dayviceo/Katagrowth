"use client";

/**
 * Casca única de diálogo (auditoria UX comercial 2026-12-16, P1-6).
 *
 * Antes cada folha/alerta montava o próprio overlay em z-40 — o
 * mesmo nível da barra inferior, que vem depois no DOM e nascia por
 * cima da folha — e nenhum prendia o foco. Agora toda camada modal
 * passa por aqui: portal no <body>, escala de camadas única, foco
 * preso (Tab/Shift+Tab), Escape, clique no fundo, rolagem do fundo
 * travada e foco devolvido a quem abriu ao fechar.
 *
 * Escala de camadas do app (não inventar z novo fora daqui):
 *   z-30    convite de instalação (InstallPrompt)
 *   z-40    barras fixas: barra inferior, cabeçalho, sidebar
 *   z-[60]  barra fina de navegação pendente (ManagerNav)
 *   z-[70]  folhas e diálogos (pagamento, ações, cancelar, cupom,
 *           menu "Mais"/"Ações") — acima da barra inferior
 *   z-[80]  alerta global de pedido (prioridade em qualquer aba)
 *   z-[90]  alerta anti-distração do garçom/entregador
 *
 * Foco inicial seguro: quem chama pode apontar `initialFocusRef`
 * (ex.: botão fechar, "Não, manter pedido"). Sem ele, o foco vai
 * para o painel (tabIndex -1) — o leitor de tela anuncia o diálogo
 * e nenhum botão nasce "armado" para Enter/Espaço acidental, que é
 * o comportamento certo para alertas que surgem sozinhos. Nunca
 * apontar para ação destrutiva.
 *
 * Sem animação de opacidade: folha que desbota sobre a tela
 * anterior é a "transição fantasma" do P1-2. A camada nasce opaca.
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

export type DialogLayer = "sheet" | "alert" | "antidistraction";

const LAYER_CLASS: Record<DialogLayer, string> = {
  sheet: "z-[70]",
  alert: "z-[80]",
  antidistraction: "z-[90]",
};

/** Trava de rolagem com contagem: alerta sobre folha não destrava cedo. */
let scrollLockCount = 0;
let previousBodyOverflow = "";

function lockBodyScroll() {
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  scrollLockCount += 1;
}

function unlockBodyScroll() {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
  }
}

/**
 * Pilha de diálogos abertos: só o do topo responde a Tab/Escape.
 * Sem isso, um alerta sobre uma folha aberta disputaria o foco com
 * a folha de baixo e o Escape fecharia a camada errada.
 */
const dialogStack: HTMLDivElement[] = [];

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface DialogProps {
  children: ReactNode;
  /** Sem onClose o diálogo não fecha por Escape nem pelo fundo (alertas). */
  onClose?: () => void;
  /** Padrão: fecha no fundo quando há onClose. */
  closeOnBackdrop?: boolean;
  /** Padrão: fecha com Escape quando há onClose. */
  closeOnEscape?: boolean;
  role?: "dialog" | "alertdialog";
  /** id do título dentro do painel (preferido) ou rótulo direto. */
  labelledBy?: string;
  label?: string;
  layer?: DialogLayer;
  /** Foco inicial seguro; sem ele, o painel recebe o foco. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Classes do overlay (fundo, alinhamento). */
  overlayClassName?: string;
  /** Classes do painel (a caixa/folha em si). */
  panelClassName?: string;
}

export function Dialog({
  children,
  onClose,
  closeOnBackdrop,
  closeOnEscape,
  role = "dialog",
  labelledBy,
  label,
  layer = "sheet",
  initialFocusRef,
  overlayClassName = "flex items-end justify-center bg-ink-950/70 sm:items-center sm:p-4",
  panelClassName = "max-h-[92dvh] w-full min-w-0 max-w-md overflow-y-auto overscroll-contain rounded-t-[20px] bg-[var(--kg-surface)] p-5 text-[var(--kg-text)] shadow-soft sm:rounded-[4px_20px_20px_20px]",
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Portal só depois de montar: o HTML do servidor (alerta do garçom
  // pode nascer aberto) e a primeira pintura do cliente batem.
  const [mounted, setMounted] = useState(false);
  // onClose muda a cada render de quem chama; a casca lê sempre o atual
  // sem remontar listeners nem roubar o foco de novo.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const canBackdrop = closeOnBackdrop ?? onClose !== undefined;
  const canEscape = closeOnEscape ?? onClose !== undefined;
  const canEscapeRef = useRef(canEscape);
  canEscapeRef.current = canEscape;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockBodyScroll();
    if (panelRef.current) dialogStack.push(panelRef.current);

    const initial = initialFocusRef?.current;
    if (initial && panelRef.current?.contains(initial)) {
      initial.focus({ preventScroll: true });
    } else {
      panelRef.current?.focus({ preventScroll: true });
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== panelRef.current) return;
      if (event.key === "Escape") {
        if (canEscapeRef.current) {
          event.preventDefault();
          onCloseRef.current?.();
        }
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || active === panel || !panel.contains(active)) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      const index = dialogStack.indexOf(panelRef.current as HTMLDivElement);
      if (index >= 0) dialogStack.splice(index, 1);
      unlockBodyScroll();
      // Devolve o foco a quem abriu (se ainda estiver na tela).
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
    // initialFocusRef é lido uma vez na abertura, de propósito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  if (!mounted) return null;

  return createPortal(
    <div
      className={`fixed inset-0 ${LAYER_CLASS[layer]} ${overlayClassName}`}
      onClick={(event) => {
        // Só o fundo fecha; clique dentro do painel não borbulha para cá
        // como fechamento porque o alvo é outro elemento.
        if (canBackdrop && event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        tabIndex={-1}
        className={`${panelClassName} outline-none`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
