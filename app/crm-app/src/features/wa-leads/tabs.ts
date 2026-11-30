/** The sections of the WhatsApp Leads screen, as on the portal. */
export const USER_LEADS_TABS = ['leads', 'lists', 'broadcasts'] as const;
export type UserLeadsTab = (typeof USER_LEADS_TABS)[number];
