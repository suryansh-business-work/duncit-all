/** Where each page of Marketing › Competitors lives. */
export const COMPETITORS_PATH = '/competitors';
export const COMPETITORS_LIST_PATH = `${COMPETITORS_PATH}/all`;
export const COMPETITORS_ANALYSIS_PATH = `${COMPETITORS_PATH}/analysis`;
export const COMPETITORS_SUGGESTIONS_PATH = `${COMPETITORS_PATH}/suggestions`;
export const COMPETITORS_SETTINGS_PATH = `${COMPETITORS_PATH}/settings`;

/** The business a page shows, and the competitor a page opened. */
export const BUSINESS_PARAM = 'business';

export const competitorPath = (id: string): string => `${COMPETITORS_LIST_PATH}/${encodeURIComponent(id)}`;

/** A page of the section, opened on one business. */
export const withBusiness = (path: string, businessId?: string | null): string => (businessId ? `${path}?${BUSINESS_PARAM}=${encodeURIComponent(businessId)}` : path);

/** The search results waiting on a person: the second tab of the list. */
export const foundPath = (businessId?: string | null): string => `${withBusiness(COMPETITORS_LIST_PATH, businessId)}${businessId ? '&' : '?'}selectedtab=found`;

/** The roles that run, delete and configure; everyone else with a seat tracks and works the suggestions. */
const MANAGE_ROLES = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER']);

export const canManageCompetitors = (roles: readonly string[] | null | undefined): boolean => (roles ?? []).some((role) => MANAGE_ROLES.has(role));
