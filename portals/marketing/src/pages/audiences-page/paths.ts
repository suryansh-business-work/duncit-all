/** Where each kind of audience lives. */
export const AUDIENCE_PATHS = {
  hub: '/audience',
  inApp: '/audience/in-app',
  inAppNew: '/audience/in-app/new',
  crm: '/audience/crm',
  crmNew: '/audience/crm/new',
  list: (id: string) => `/audience/${id}`,
} as const;

/** The seats the server lets build an audience of CRM leads. It decides; this only shapes the page. */
const CRM_AUDIENCE_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER', 'CRM_MANAGER']);

/** The seats shown a lead's address and number in full. */
const READS_CONTACTS = new Set(['SUPER_ADMIN', 'CRM_MANAGER']);

export const readsLeadContacts = (roles: readonly string[] | null | undefined): boolean =>
  (roles ?? []).some((role) => READS_CONTACTS.has(role));

export const canUseCrmAudience = (roles: readonly string[] | null | undefined): boolean =>
  (roles ?? []).some((role) => CRM_AUDIENCE_ROLES.has(role));
