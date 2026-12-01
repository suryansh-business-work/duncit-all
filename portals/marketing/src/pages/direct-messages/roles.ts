/**
 * Who may delete a sent message or take the chats out as a file: the gate the
 * server holds (social.chat.resolver.ts). Hiding a button is a courtesy; the
 * server refuses regardless.
 */
const MANAGE_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER']);

export const canManageChats = (roles: readonly string[] | null | undefined): boolean => (roles ?? []).some((role) => MANAGE_ROLES.has(role));
