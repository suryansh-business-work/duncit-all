/**
 * Who may do what in Direct Messages: the gates the server holds
 * (social.chat.resolver.ts, social.automation.resolver.ts,
 * marketingLead.resolver.ts). Hiding a button is a courtesy; the server refuses
 * regardless.
 */
const MANAGE_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER']);

const manages = (roles: readonly string[] | null | undefined): boolean => (roles ?? []).some((role) => MANAGE_ROLES.has(role));

/** Delete a sent message, take the chats out as a file, let the AI answer a chat, change Automation. */
export const canManageChats = manages;

/** Map a chat to a CRM lead, or hand a pipeline lead to the CRM: a seat in both. */
export const canMapChats = manages;
