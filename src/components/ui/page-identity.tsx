/**
 * Cabecalho de página minimalista (simplificacao 2026-12-16).
 *
 * Feedback do Dayvidson após o redesign colorido: simples, legível,
 * contraste garantido. Todas as telas usam o mesmo cabecalho limpo;
 * a diferenciacao e titulo, conteudo e layout — não cor. O tipo
 * PageIdentity e mantido para não quebrar as paginas; ele só escolhe
 * icone e rotulo, sem acento colorido nem padrão decorativo.
 */
import type { ReactNode } from "react";

export type PageIdentity =
  | "command" // Dashboard: centro de comando
  | "queue" // Pedidos: fila operacional
  | "tv" // Cozinha: painel TV alto contraste
  | "action" // Garçom: ação rápida, alvos enormes
  | "route" // Entregas: rota e endereço
  | "bank" // Financeiro: clareza bancaria
  | "people" // Equipe: pessoas e funções
  | "catalog" // Cardápio gestão: catálogo visual
  | "extras" // Adicionais: combinacoes
  | "studio" // Identidade: estudio de marca
  | "print" // QR Codes: grade imprimivel
  | "technical" // Dominios: status tecnico
  | "settings" // Configuracoes: ajustes agrupados
  | "plan" // Assinatura: plano e limites
  | "chat" // Suporte: conversa
  | "analysis" // Estatisticas: analise
  | "inbox" // Avisos: caixa de entrada
  | "platform"; // Master: controle da plataforma

const IDENTITY_META: Record<
  PageIdentity,
  { eyebrow: string; icon: string }
> = {
  command: { eyebrow: "Centro de comando", icon: "M4 13h4V4H4v9Zm0 7h4v-5H4v5Zm6 0h4V11h-4v9Zm6 0h4v-7h-4v7Zm-6-11h4V4h-4v5Z" },
  queue: { eyebrow: "Fila operacional", icon: "M4 6h16v2H4V6Zm0 5h16v2H4v-2Zm0 5h10v2H4v-2Z" },
  // Cozinha: cloche (tampa de servir) — leitura imediata, sem silhueta ambígua.
  tv: { eyebrow: "Painel da cozinha", icon: "M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM4 17a8 8 0 0 1 16 0H4Zm-1.5 2h19a1 1 0 0 1 0 2h-19a1 1 0 0 1 0-2Z" },
  action: { eyebrow: "Salão em movimento", icon: "M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z" },
  route: { eyebrow: "Rota de entrega", icon: "M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" },
  bank: { eyebrow: "Caixa e resultado", icon: "M3 9.5 12 4l9 5.5V11H3V9.5ZM5 13h3v6H5v-6Zm5.5 0h3v6h-3v-6ZM16 13h3v6h-3v-6ZM3 20h18v1.5H3V20Z" },
  people: { eyebrow: "Pessoas e funções", icon: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 1a3.5 3.5 0 1 0-2.6-5.8A5.5 5.5 0 0 1 15 11c.3 0 .7 0 1 .1ZM2 20c.6-3.4 3.4-5 7-5s6.4 1.6 7 5H2Zm15.6-.4c-.3-2.2-1.4-3.8-3.1-4.7 3 .3 5.4 1.8 5.9 4.7h-2.8Z" },
  catalog: { eyebrow: "Catálogo visual", icon: "M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z" },
  extras: { eyebrow: "Combinações e extras", icon: "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z" },
  studio: { eyebrow: "Estúdio de marca", icon: "M12 3a9 9 0 1 0 0 18c1.2 0 2-.9 2-2 0-.6-.3-1-.6-1.4-.3-.4-.4-.8-.4-1.2 0-.8.7-1.4 1.5-1.4H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8ZM7.5 12a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm3-4.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z" },
  print: { eyebrow: "Mesas e QR imprimível", icon: "M4 4h6v6H4V4Zm2 2v2h2V6H6Zm8-2h6v6h-6V4Zm2 2v2h2V6h-2ZM4 14h6v6H4v-6Zm2 2v2h2v-2H6Zm8-2h2v2h-2v-2Zm4 0h2v2h-2v-2Zm-4 4h2v2h-2v-2Zm4 0h2v2h-2v-2Z" },
  technical: { eyebrow: "Endereços e status técnico", icon: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm7.9 9H15a15.6 15.6 0 0 0-1.3-6.2A8 8 0 0 1 19.9 11ZM12 4.1c.9 1.2 2.2 3.6 2.7 6.9H9.3C9.8 7.7 11.1 5.3 12 4.1ZM4.1 13h4.9c.2 2.3.8 4.4 1.7 6.1A8 8 0 0 1 4.1 13Zm0-2a8 8 0 0 1 6.6-6.1C9.8 6.6 9.2 8.7 9 11H4.1Zm7.9 8.9c-.9-1.2-2.2-3.6-2.7-6.9h5.4c-.5 3.3-1.8 5.7-2.7 6.9Zm1.3-1.9c.9-1.7 1.5-3.8 1.7-6h4.9a8 8 0 0 1-6.6 6Z" },
  settings: { eyebrow: "Ajustes da operação", icon: "M4 7h10v2H4V7Zm14 0h2v2h-2V7ZM4 15h4v2H4v-2Zm8 0h8v2h-8v-2ZM15.5 5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8.5 13a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" },
  plan: { eyebrow: "Plano e limites", icon: "M12 2 3 7v2h18V7L12 2Zm-7 9v8H3v3h18v-3h-2v-8h-3v8h-3v-8h-2v8H8v-8H5Z" },
  chat: { eyebrow: "Conversa com a plataforma", icon: "M4 3h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-5 4V4a1 1 0 0 1 1-1Z" },
  analysis: { eyebrow: "Análise de desempenho", icon: "M4 20V10h3v10H4Zm6.5 0V4h3v16h-3ZM17 20v-7h3v7h-3Z" },
  inbox: { eyebrow: "Caixa de entrada", icon: "M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5Zm2 2v.4l7 4.4 7-4.4V7H5Z" },
  platform: { eyebrow: "Controle da plataforma", icon: "M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" },
};

/**
 * Classes de identidade como literais completos, nunca montadas por
 * template (prefixo + identity): o Tailwind varre o código-fonte e
 * poda de `@layer components` qualquer classe que não aparece escrita
 * por inteiro. Era a causa do P0 da cozinha no celular (2026-12-16):
 * `.kg-id-tv`/`.kg-page-tv` (fundo escuro) sumiam do CSS gerado,
 * mas as regras filhas de texto branco ficavam — título, descrição e
 * colunas brancos sobre o fundo claro da página.
 */
const IDENTITY_HEADER_CLASS: Record<PageIdentity, string> = {
  command: "kg-id-command",
  queue: "kg-id-queue",
  tv: "kg-id-tv",
  action: "kg-id-action",
  route: "kg-id-route",
  bank: "kg-id-bank",
  people: "kg-id-people",
  catalog: "kg-id-catalog",
  extras: "kg-id-extras",
  studio: "kg-id-studio",
  print: "kg-id-print",
  technical: "kg-id-technical",
  settings: "kg-id-settings",
  plan: "kg-id-plan",
  chat: "kg-id-chat",
  analysis: "kg-id-analysis",
  inbox: "kg-id-inbox",
  platform: "kg-id-platform",
};

const IDENTITY_PAGE_CLASS: Record<PageIdentity, string> = {
  command: "kg-page-command",
  queue: "kg-page-queue",
  tv: "kg-page-tv",
  action: "kg-page-action",
  route: "kg-page-route",
  bank: "kg-page-bank",
  people: "kg-page-people",
  catalog: "kg-page-catalog",
  extras: "kg-page-extras",
  studio: "kg-page-studio",
  print: "kg-page-print",
  technical: "kg-page-technical",
  settings: "kg-page-settings",
  plan: "kg-page-plan",
  chat: "kg-page-chat",
  analysis: "kg-page-analysis",
  inbox: "kg-page-inbox",
  platform: "kg-page-platform",
};

/**
 * Cabecalho limpo da página: icone neutro, rotulo, titulo e subtitulo
 * legiveis. `children` = acoes/stats.
 *
 * Sprint UX/UI mobile (Parte A): no celular o cabecalho e compacto
 * (sem cartao-heroi, titulo ~21px, icone menor, rotulo escondido —
 * regras em globals.css .kg-id-*); acoes/stats descem para a linha
 * de baixo em largura total contida, sem estourar 360px. Desktop
 * mantem o cartao com presenca; cozinha (tv) mantem leitura de longe.
 */
export function IdentityHeader({
  identity,
  title,
  subtitle,
  children,
}: {
  identity: PageIdentity;
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  const meta = IDENTITY_META[identity];
  return (
    <header className={`kg-id-header ${IDENTITY_HEADER_CLASS[identity]}`}>
      <div className="relative z-10 flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-3">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-3.5">
          <span className="kg-id-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current sm:h-6 sm:w-6">
              <path d={meta.icon} />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <p className="kg-id-eyebrow">{meta.eyebrow}</p>
            <h1 className="kg-id-title">{title}</h1>
            {subtitle && <p className="kg-id-subtitle">{subtitle}</p>}
          </div>
        </div>
        {children && (
          <div className="relative z-10 w-full min-w-0 max-w-full break-words sm:w-auto sm:shrink-0">
            {children}
          </div>
        )}
      </div>
    </header>
  );
}

/** Classe do container da página (operação mantem alvos grandes; cozinha, TV escura). */
export function pageIdentityClass(identity: PageIdentity): string {
  return `kg-page ${IDENTITY_PAGE_CLASS[identity]}`;
}
