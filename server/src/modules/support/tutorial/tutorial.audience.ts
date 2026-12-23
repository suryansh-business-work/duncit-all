import { hasPortalAccess } from '@modules/portals/portal.gate';
import type { TutorialAudience } from './tutorial.model';

/**
 * Staff-only Learnings: internal training videos for the staff consoles, watched
 * in the Learning console (learning.duncit.com) and nowhere a member or partner
 * looks. Every member read adds PUBLIC_AUDIENCE; every staff read asks
 * canWatchStaffPortal. The server is the gate, not the nav.
 */

/** The portals a staff video is filed under. */
export const STAFF_LEARNING_PORTALS = ['crm', 'finance', 'support', 'marketing', 'onboarding', 'admin', 'partners'] as const;
export type StaffLearningPortal = (typeof STAFF_LEARNING_PORTALS)[number];

export const isStaffLearningPortal = (key: string): key is StaffLearningPortal =>
  (STAFF_LEARNING_PORTALS as readonly string[]).includes(key);

/** They see every portal's staff videos: the platform admins and the Learning console's own seat. */
export const LEARNING_ALL_PORTALS_ROLES: readonly string[] = ['SUPER_ADMIN', 'LEARNING_MANAGER'];

/**
 * The consoles whose staff watch a portal's videos. The Partners app is not a
 * staff console (every partner opens it), so its training goes to the staff who
 * onboard and run partners: the Onboarding, Venues and Hosts consoles.
 */
const STAFF_PORTAL_CONSOLES: Record<StaffLearningPortal, readonly string[]> = {
  crm: ['crm'],
  finance: ['finance'],
  support: ['support'],
  marketing: ['marketing'],
  onboarding: ['onboarding'],
  admin: ['admin'],
  partners: ['onboarding', 'venues', 'hosts'],
};

/** Whether these roles may watch the staff videos of this portal. An unknown portal fails closed. */
export function canWatchStaffPortal(portal: string | null | undefined, roles: readonly string[]): boolean {
  if (!portal || !isStaffLearningPortal(portal)) return false;
  if (roles.some((role) => LEARNING_ALL_PORTALS_ROLES.includes(role))) return true;
  return STAFF_PORTAL_CONSOLES[portal].some((console) => hasPortalAccess(console, roles));
}

/** The staff portals these roles may watch, in list order. */
export const staffPortalsFor = (roles: readonly string[]): StaffLearningPortal[] =>
  STAFF_LEARNING_PORTALS.filter((portal) => canWatchStaffPortal(portal, roles));

/** What every member, partner and public read adds: a row without the field is PUBLIC. */
export const PUBLIC_AUDIENCE = { audience: { $ne: 'STAFF' } } as const;

/** Whether these roles may watch this video: anyone a PUBLIC one, the portal's staff a STAFF one. */
export function canWatch(doc: { audience?: TutorialAudience | null; portal?: string | null }, roles: readonly string[]): boolean {
  return doc.audience !== 'STAFF' || canWatchStaffPortal(doc.portal, roles);
}
