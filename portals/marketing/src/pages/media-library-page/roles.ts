/**
 * Who may add, change and remove Media Library images and make banners — the
 * server's EDIT_ROLES (crm/marketing/podPromo/podPromo.types.ts), which both
 * the Media Library and Banners resolvers hold. Readers see everything and
 * change nothing. Hiding a button here is a courtesy; the server refuses
 * regardless.
 */
const EDIT_ROLES = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR']);

export const canEditCreative = (roles: readonly string[] | null | undefined): boolean => (roles ?? []).some((role) => EDIT_ROLES.has(role));
