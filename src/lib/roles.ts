import {
  R,
  ROLE_GROUPS,
  ROLE_LABELS,
  ROLE_TO_TEAM,
  type DeadlineTeam,
  type UserRole,
} from "@/lib/constants";

export { ROLE_LABELS };

/** Checks whether a role belongs to an allowed role list. */
export function hasRole(role: UserRole, allowed: readonly UserRole[]): boolean {
  return allowed.includes(role);
}

/** Returns the deadline team mapped to the given user role, or null. */
export function getRoleTeam(role: UserRole): DeadlineTeam | null {
  return ROLE_TO_TEAM[role] ?? null;
}

/** Checks if the given role is a team head role. */
export function isHeadRole(role: UserRole): boolean {
  return role.endsWith("-head");
}

/** Checks whether the role is permitted to create or delete deadlines. */
export function canAssignDeadlines(role: UserRole): boolean {
  return role === R.a || isHeadRole(role);
}

/** Returns the default landing route for a user role. */
export function getDefaultHomePath(role: UserRole): string {
  if (hasRole(role, ROLE_GROUPS.EVENTS)) return "/";
  if (role === R.r || role === R.rh) return "/admin/registrations";
  if (role === R.f || role === R.fh) return "/admin/finance";
  return "/admin/deadlines";
}
