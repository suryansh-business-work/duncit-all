/**
 * Who may do what, by role — the same gates the server holds
 * (leadMove.resolver.ts, and marketing.resolver.ts for the owner list).
 * Hiding a button here is a courtesy; the server refuses regardless.
 */
/** Tools › Move leads files CRM leads under another type (leadMove.resolver.ts). */
const MOVE_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER', 'CRM_MANAGER']);
/** The owner picker lists everybody who can open this portal — a list only these roles may read. */
const OWNER_PICKER_ROLES = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER']);

const hasAny = (roles: readonly string[] | null | undefined, allowed: ReadonlySet<string>) =>
  (roles ?? []).some((role) => allowed.has(role));

export const canPickOwner = (roles: readonly string[] | null | undefined): boolean => hasAny(roles, OWNER_PICKER_ROLES);

/** Moving CRM leads to another lead type is a manager's call, the CRM's or Marketing's. */
export const canMoveLeads = (roles: readonly string[] | null | undefined): boolean => hasAny(roles, MOVE_ROLES);
