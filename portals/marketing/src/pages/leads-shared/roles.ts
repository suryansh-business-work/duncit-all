/**
 * Who may do what, by role — the same gate the server holds
 * (marketing.resolver.ts for the owner list). Hiding a button here is a
 * courtesy; the server refuses regardless.
 */
/** The owner picker lists everybody who can open this portal — a list only these roles may read. */
const OWNER_PICKER_ROLES = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER']);

export const canPickOwner = (roles: readonly string[] | null | undefined): boolean => (roles ?? []).some((role) => OWNER_PICKER_ROLES.has(role));
