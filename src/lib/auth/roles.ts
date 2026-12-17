/**
 * Papeis do restaurante (tenant_members.role).
 * Base (0001): owner, manager, staff. Equipe e operação (0020):
 * waiter (garçom), kitchen (cozinha), courier (entregador).
 * Cada função operacional tem sua tela própria; owner/manager veem
 * tudo; staff mantem o comportamento histórico (opera pedidos,
 * leitura de catálogo/configuracoes).
 */
export type GlobalRole = "platform_admin" | "tenant_user";
export type MemberRole = "owner" | "manager" | "staff" | "waiter" | "kitchen" | "courier";

export const MEMBER_ROLES: MemberRole[] = ["owner", "manager", "staff", "waiter", "kitchen", "courier"];

export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Dono",
  manager: "Gerente",
  staff: "Atendente / equipe",
  waiter: "Garçom",
  kitchen: "Cozinha",
  courier: "Entregador",
};

export const MEMBER_ROLE_RANK: Record<MemberRole, number> = {
  waiter: 1,
  kitchen: 1,
  courier: 1,
  staff: 1,
  manager: 2,
  owner: 3,
};

export function isMemberRole(value: string): value is MemberRole {
  return (MEMBER_ROLES as string[]).includes(value);
}

/** Escrever catálogo/configuracoes: somente dono ou gerente. */
export function canManageCatalog(role: MemberRole): boolean {
  return role === "owner" || role === "manager";
}

/**
 * Cadastrar/editar funcionários: dono ou gerente (ideia do Dayvidson
 * 2026-12-16). Gerente não cria, edita nem desativa DONO — essa trava
 * fica nas actions/serviço de equipe.
 */
export function canManageTeam(role: MemberRole): boolean {
  return role === "owner" || role === "manager";
}

export function canManageMembers(role: MemberRole): boolean {
  return canManageTeam(role);
}

/** Avancar status na cozinha/pedidos: dono, gerente, atendente ou cozinha. */
export function canAdvanceKitchen(role: MemberRole): boolean {
  return role === "owner" || role === "manager" || role === "staff" || role === "kitchen";
}

/** Cancelar pedido pelo restaurante: dono, gerente ou atendente. */
export function canCancelOrders(role: MemberRole): boolean {
  return role === "owner" || role === "manager" || role === "staff";
}

/** Tela inicial de cada função após o login. */
export function roleHomePath(role: MemberRole): string {
  switch (role) {
    case "waiter":
      return "/manager/waiter";
    case "kitchen":
      return "/manager/kitchen";
    case "courier":
      return "/manager/courier";
    default:
      return "/manager";
  }
}

/**
 * Acesso por rota do Manager (validado no layout E nas actions, não
 * só esconder menu):
 * - owner/manager/staff: tudo (staff mantem o comportamento atual;
 *   escrita continua barrada nas actions por canManageCatalog).
 * - waiter: Garçom + Pedidos (leitura).
 * - kitchen: Cozinha + Pedidos (operação da cozinha).
 * - courier: Entregas + Pedidos (leitura).
 */
export function canAccessManagerPath(role: MemberRole, pathname: string): boolean {
  if (role === "owner" || role === "manager" || role === "staff") return true;
  const path = pathname.replace(/\/+$/, "") || "/manager";
  const allowed: Record<string, string[]> = {
    waiter: ["/manager/waiter", "/manager/orders", "/manager/notifications"],
    kitchen: ["/manager/kitchen", "/manager/orders", "/manager/notifications"],
    courier: ["/manager/courier", "/manager/orders", "/manager/notifications"],
  };
  return (allowed[role] ?? []).some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** Itens de navegacao visiveis por função (ordem de exibicao). */
export interface ManagerNavItem {
  href: string;
  label: string;
  roles: MemberRole[] | "all";
}

const BACK_OFFICE: MemberRole[] = ["owner", "manager", "staff"];
export const MANAGER_NAV: ManagerNavItem[] = [
  { href: "/manager", label: "Início", roles: BACK_OFFICE },
  { href: "/manager/orders", label: "Pedidos", roles: "all" },
  { href: "/manager/kitchen", label: "Cozinha", roles: ["owner", "manager", "staff", "kitchen"] },
  { href: "/manager/waiter", label: "Garçom", roles: ["owner", "manager", "waiter"] },
  { href: "/manager/courier", label: "Entregas", roles: ["owner", "manager", "courier"] },
  { href: "/manager/team", label: "Equipe", roles: ["owner", "manager"] },
  { href: "/manager/finance", label: "Financeiro", roles: BACK_OFFICE },
  { href: "/manager/catalog", label: "Cardápio", roles: BACK_OFFICE },
  { href: "/manager/addons", label: "Adicionais", roles: BACK_OFFICE },
  { href: "/manager/identity", label: "Identidade", roles: BACK_OFFICE },
  { href: "/manager/qr", label: "QR Codes", roles: BACK_OFFICE },
  { href: "/manager/domains", label: "Domínios", roles: BACK_OFFICE },
  { href: "/manager/settings", label: "Configurações", roles: BACK_OFFICE },
  { href: "/manager/subscription", label: "Assinatura", roles: BACK_OFFICE },
  { href: "/manager/support", label: "Suporte", roles: BACK_OFFICE },
  { href: "/manager/stats", label: "Estatísticas", roles: BACK_OFFICE },
  { href: "/manager/customers", label: "Clientes", roles: BACK_OFFICE },
];

export function navForRole(role: MemberRole): ManagerNavItem[] {
  return MANAGER_NAV.filter((item) => item.roles === "all" || item.roles.includes(role));
}

/**
 * Agrupamento de exibicao (Operacao/Financeiro/Administracao) da
 * folha "Mais" e da sidebar. So organiza os itens que navForRole já
 * entregou — não muda permissão nem visibilidade. Implementacao
 * pura em src/lib/manager/nav-groups.ts.
 */
export {
  NAV_GROUPS,
  OTHER_NAV_GROUP_ID,
  OTHER_NAV_GROUP_TITLE,
  QUICK_ACTIONS,
  groupNavItems,
  quickActionsForItems,
} from "@/lib/manager/nav-groups";
export type {
  NavGroupDefinition,
  NavGroupId,
  NavItemGroup,
  QuickAction,
} from "@/lib/manager/nav-groups";
