import type { DeadlineTeam, UserRole } from "@/lib/schemas";

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  pr: "PR",
  "pr-head": "PR Head",
  tech: "Tech",
  "tech-head": "Tech Head",
  finance: "Finance",
  "finance-head": "Finance Head",
  reg: "Reg",
  "reg-head": "Reg Head",
  pc: "PC",
  "pc-head": "PC Head",
  sr: "SR",
  "sr-head": "SR Head",
  design: "Design",
  "design-head": "Design Head",
  execom: "Execom",
  "execom-head": "Execom Head",
  "leap-pc": "Leap PC",
  "leap-pc-head": "Leap PC Head",
  doc: "Doc",
  "doc-head": "Doc Head",
  operations: "Operations",
  "operations-head": "Operations Head",
  member: "Member",
};

const ROLE_TO_TEAM: Partial<Record<UserRole, DeadlineTeam>> = {
  pr: "PR",
  "pr-head": "PR",
  tech: "Tech",
  "tech-head": "Tech",
  finance: "Finance",
  "finance-head": "Finance",
  reg: "Registration",
  "reg-head": "Registration",
  pc: "PC",
  "pc-head": "PC",
  sr: "SR",
  "sr-head": "SR",
  design: "Design",
  "design-head": "Design",
  execom: "Execom Members",
  "execom-head": "Execom Members",
  "leap-pc": "Leap PC",
  "leap-pc-head": "Leap PC",
  doc: "Doc",
  "doc-head": "Doc",
  operations: "Operations",
  "operations-head": "Operations",
};

export function getRoleTeam(role: UserRole): DeadlineTeam | null {
  return ROLE_TO_TEAM[role] ?? null;
}

export function isHeadRole(role: UserRole): boolean {
  return role.endsWith("-head");
}

export function canAssignDeadlines(role: UserRole): boolean {
  return role === "admin" || isHeadRole(role);
}

export function getDefaultHomePath(role: UserRole): string {
  if (role === "admin" || role === "pr" || role === "pr-head") return "/";
  if (role === "reg" || role === "reg-head") return "/admin/registrations";
  if (role === "finance" || role === "finance-head") return "/admin/finance";
  if (role === "tech" || role === "tech-head") return "/admin/qr";
  return "/admin/deadlines";
}
