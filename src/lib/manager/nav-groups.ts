/**
 * Agrupamento puro das telas do painel (folha "Mais" + sidebar).
 *
 * Quem decide QUAIS telas cada função vê continua sendo
 * navForRole/permissões em src/lib/auth/roles.ts — aqui só se
 * organiza, para exibição, a lista de itens que o papel já recebeu
 * (prop `items` do ManagerNav). Nenhum href novo é inventado: só
 * telas existentes de MANAGER_NAV, mais Avisos nas ações rápidas
 * (rota aberta a todas as funções, ver canAccessManagerPath).
 *
 * Ordem de exibição dos grupos: Operação (uso diário) primeiro,
 * depois Financeiro e Administração. Dentro de cada grupo vale a
 * ordem dos hrefs abaixo, não a ordem de MANAGER_NAV — é o que põe
 * Estatísticas ao lado de Financeiro e Suporte junto da operação.
 * Item fora de qualquer grupo cai em "Outras telas" no fim: tela
 * nova nunca some do menu por esquecimento neste arquivo.
 */

export type NavGroupId = "operacao" | "financeiro" | "administracao" | "outras";

export interface NavGroupDefinition {
  id: Exclude<NavGroupId, "outras">;
  title: string;
  hrefs: readonly string[];
}

export const NAV_GROUPS: readonly NavGroupDefinition[] = [
  {
    id: "operacao",
    title: "Operação",
    hrefs: [
      "/manager",
      "/manager/orders",
      "/manager/kitchen",
      "/manager/waiter",
      "/manager/courier",
      "/manager/support",
    ],
  },
  {
    id: "financeiro",
    title: "Financeiro",
    hrefs: ["/manager/finance", "/manager/stats", "/manager/customers", "/manager/subscription"],
  },
  {
    id: "administracao",
    title: "Administração",
    hrefs: [
      "/manager/team",
      "/manager/catalog",
      "/manager/addons",
      "/manager/identity",
      "/manager/qr",
      "/manager/domains",
      "/manager/settings",
    ],
  },
];

export const OTHER_NAV_GROUP_ID: NavGroupId = "outras";
export const OTHER_NAV_GROUP_TITLE = "Outras telas";

export interface NavItemGroup<T extends { href: string }> {
  id: NavGroupId;
  title: string;
  items: T[];
}

/**
 * Agrupa os itens recebidos (já filtrados por função) nos grupos de
 * NAV_GROUPS, na ordem definida, omitindo grupos vazios. Itens com
 * href desconhecido vão para "Outras telas" (ordem de entrada),
 * sempre por último. Não muta a lista de entrada.
 */
export function groupNavItems<T extends { href: string }>(
  items: readonly T[],
): NavItemGroup<T>[] {
  const byHref = new Map<string, T[]>();
  for (const item of items) {
    const bucket = byHref.get(item.href);
    if (bucket) bucket.push(item);
    else byHref.set(item.href, [item]);
  }

  const knownHrefs = new Set(NAV_GROUPS.flatMap((group) => group.hrefs));
  const groups: NavItemGroup<T>[] = [];

  for (const definition of NAV_GROUPS) {
    const groupItems = definition.hrefs.flatMap((href) => byHref.get(href) ?? []);
    if (groupItems.length > 0) {
      groups.push({ id: definition.id, title: definition.title, items: groupItems });
    }
  }

  const others = items.filter((item) => !knownHrefs.has(item.href));
  if (others.length > 0) {
    groups.push({ id: OTHER_NAV_GROUP_ID, title: OTHER_NAV_GROUP_TITLE, items: others });
  }

  return groups;
}

/**
 * Ações rápidas do botão central da barra inferior (só quem tem
 * muitas telas — ver ManagerNav). São atalhos de operação para
 * rotas existentes, não um segundo "Mais": pedidos abertos,
 * cozinha, QR das mesas e avisos. Compartilhar cardápio não entra
 * porque aqui não há slug do restaurante.
 */
export interface QuickAction {
  href: string;
  label: string;
  description: string;
}

export const QUICK_ACTIONS: readonly QuickAction[] = [
  {
    href: "/manager/orders",
    label: "Ver pedidos abertos",
    description: "Pedidos aguardando ação da equipe",
  },
  {
    href: "/manager/kitchen",
    label: "Cozinha",
    description: "Preparar pedidos e marcar como prontos",
  },
  {
    href: "/manager/qr",
    label: "QR das mesas",
    description: "Códigos para o cliente pedir na mesa",
  },
  {
    href: "/manager/notifications",
    label: "Avisos",
    description: "Convites, pedidos atribuídos e escala",
  },
];

/**
 * Ações rápidas disponíveis para os itens do papel: a ação só
 * aparece se a tela dela está entre os itens recebidos. Avisos é a
 * exceção — não é item de MANAGER_NAV, mas é rota de todas as
 * funções (canAccessManagerPath), então sempre aparece.
 */
export function quickActionsForItems(
  items: readonly { href: string }[],
): QuickAction[] {
  const available = new Set(items.map((item) => item.href));
  return QUICK_ACTIONS.filter(
    (action) => action.href === "/manager/notifications" || available.has(action.href),
  );
}

/* ---------------- busca + recentes da folha "Mais" ---------------- */

/** Minúsculas sem acento: "estatistica" acha "Estatísticas". */
export function normalizeNavSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Filtra as telas do papel pelo texto da busca (rótulo ou href, sem
 * acento/caixa). Consulta vazia devolve tudo, na ordem recebida.
 */
export function filterNavItems<T extends { href: string; label: string }>(
  items: readonly T[],
  query: string,
): T[] {
  const q = normalizeNavSearch(query);
  if (!q) return [...items];
  return items.filter(
    (item) =>
      normalizeNavSearch(item.label).includes(q) ||
      normalizeNavSearch(item.href.replace("/manager/", "").replace(/-/g, " ")).includes(q),
  );
}

/** Máximo de atalhos recentes na folha "Mais". */
export const MAX_RECENT_NAV = 4;

/**
 * Recentes reais (telas tocadas neste aparelho): o href novo vai
 * para a frente, sem duplicar, só hrefs que o papel ainda tem e no
 * teto de MAX_RECENT_NAV. Puro — quem grava/lê o localStorage é o
 * ManagerNav.
 */
export function mergeRecentNavHrefs(
  recent: readonly string[],
  href: string,
  validHrefs: readonly string[],
  max: number = MAX_RECENT_NAV,
): string[] {
  const valid = new Set(validHrefs);
  if (!valid.has(href)) return recent.filter((h) => valid.has(h)).slice(0, max);
  return [href, ...recent.filter((h) => h !== href && valid.has(h))].slice(0, max);
}

/** Lê os recentes salvos com validação: lixo/corrompido vira []. */
export function parseRecentNavHrefs(
  raw: string | null,
  validHrefs: readonly string[],
  max: number = MAX_RECENT_NAV,
): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = new Set(validHrefs);
    const seen = new Set<string>();
    const result: string[] = [];
    for (const entry of parsed) {
      if (typeof entry !== "string" || !valid.has(entry) || seen.has(entry)) continue;
      seen.add(entry);
      result.push(entry);
      if (result.length >= max) break;
    }
    return result;
  } catch {
    return [];
  }
}
