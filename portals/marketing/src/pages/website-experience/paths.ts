/** Where Website Campaigns and Website Occasions live in this console. */
export const WEBSITE_CAMPAIGNS_PATH = '/campaigns/website';
export const WEBSITE_OCCASIONS_PATH = '/occasions/website';

export const recordPath = (base: string, id: string): string => `${base}/${encodeURIComponent(id)}`;
export const editRecordPath = (base: string, id: string): string => `${recordPath(base, id)}/edit`;

/** A new record, blank or from a template. */
export const newRecordPath = (base: string, template?: string): string => (template ? `${base}/new?template=${encodeURIComponent(template)}` : `${base}/new`);

/** The seats the server lets read and write drafts. It decides; this only shapes the sidebar. */
const EDITORS = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR']);

export const mayWorkOnWebsites = (roles: readonly string[]): boolean => roles.some((role) => EDITORS.has(role));
