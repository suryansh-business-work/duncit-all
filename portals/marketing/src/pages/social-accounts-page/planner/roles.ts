/**
 * Who sends posts out without anyone else's yes: the server's own rule
 * (social.publish.roles.ts). They also delete from the networks and change the
 * calendar's settings; the server refuses anyone else.
 */
const PUBLISHERS = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER']);

export const canPublish = (roles: readonly string[] | null | undefined): boolean => (roles ?? []).some((role) => PUBLISHERS.has(role));
