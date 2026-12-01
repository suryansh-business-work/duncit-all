/**
 * Who may do what to comments, by role — the same gates the server holds
 * (social.inbox.resolver.ts). Hiding a button here is a courtesy; the server
 * refuses regardless.
 */
const DELETE_ROLES = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER']);
const SETTINGS_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER']);

const holds = (roles: readonly string[] | null | undefined, allowed: ReadonlySet<string>): boolean => (roles ?? []).some((role) => allowed.has(role));

/** Taking a comment down cannot be undone, so it is not an editor's. */
export const canDeleteComments = (roles: readonly string[] | null | undefined): boolean => holds(roles, DELETE_ROLES);

/** Changing what the automation does is a manager's. */
export const canChangeCommentSettings = (roles: readonly string[] | null | undefined): boolean => holds(roles, SETTINGS_ROLES);
