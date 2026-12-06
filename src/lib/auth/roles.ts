export type GlobalRole = "platform_admin" | "tenant_user";
export type MemberRole = "owner" | "manager" | "staff";

export const MEMBER_ROLE_RANK: Record<MemberRole, number> = { staff: 1, manager: 2, owner: 3 };

export function canManageCatalog(role: MemberRole): boolean {
  return MEMBER_ROLE_RANK[role] >= MEMBER_ROLE_RANK.manager;
}
export function canManageMembers(role: MemberRole): boolean {
  return role === "owner";
}
