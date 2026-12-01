const RATE_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER', 'COMMUNICATIONS_MANAGER']);

/** The seats the server lets change what messages cost. It decides; this only shapes the page. */
export const mayEditRates = (roles: readonly string[] | null | undefined): boolean => (roles ?? []).some((role) => RATE_ROLES.has(role));
