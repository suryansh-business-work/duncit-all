import type { AuthUser } from '@context';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { hasPortalAccess } from '@modules/portals/portal.gate';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { anyVenuePlanIncludes } from '@modules/venues/venuePlan/venuePlan.gate';
import { findStudioEndpoint, opensEndpoint, STUDIO_ENDPOINTS, type StudioEndpoint } from '../catalog/endpoints';
import { MCP_PORTAL_KEY } from '../mcp.constants';

/**
 * Self-serve MCP for partners. An MCP role (MCP_USER, MCP_MANAGER, SUPER_ADMIN)
 * connects any connector, exactly as before. Without one, a partner may connect
 * an AI app to their own studio's connector alone — Venue Studio for a venue
 * owner, Host Studio for a host and so on — and to nothing else: their token is
 * bound to that connector's URL (http/mcp.router.ts `tokenFits`), and every
 * check below runs again when the code is exchanged and on every call.
 *
 * Venue Studio is also a paid feature: the `venue_smart_mcp` flag must be on and
 * the person must own a venue whose running plan includes it.
 */

/** Why a studio connector is closed to this person: not that partner, switched off, or not in their plan. */
export type StudioLock = 'NO_ROLE' | 'FLAG' | 'PLAN';

const RESOURCE_PATH = /\/([a-z0-9-]+)\/mcp\/?$/;

/** The studio connector a token's resource URL names; undefined for the gateway and every other connector. */
export function studioOfResource(resource: string): StudioEndpoint | undefined {
  const key = RESOURCE_PATH.exec(resource)?.[1];
  return key ? findStudioEndpoint(key) : undefined;
}

/**
 * Whether these roles may hold an MCP connection for this resource at all: any
 * resource with an MCP role, only their own studio's without. Deny by default.
 */
export function mayUseMcpFor(roles: readonly string[], resource: string): boolean {
  if (hasPortalAccess(MCP_PORTAL_KEY, roles)) return true;
  const studio = studioOfResource(resource);
  return studio !== undefined && opensEndpoint(studio, roles);
}

/** Whether these roles may hold any MCP connection: an MCP role, or the seat of at least one studio. */
export const mayUseMcpAnywhere = (roles: readonly string[]): boolean =>
  hasPortalAccess(MCP_PORTAL_KEY, roles) || STUDIO_ENDPOINTS.some((studio) => opensEndpoint(studio, roles));

async function ownsVenueWithFeature(userId: string, flag: string): Promise<boolean> {
  const venues = await VenueModel.find({ owner_user_id: userId }).select('_id').lean();
  return anyVenuePlanIncludes(
    venues.map((venue) => String(venue._id)),
    flag
  );
}

/** Why this person cannot use the studio connector now, or null when they can. A super admin is never locked. */
export async function studioLockFor(studio: StudioEndpoint, user: AuthUser): Promise<StudioLock | null> {
  if (!opensEndpoint(studio, user.roles)) return 'NO_ROLE';
  const flag = studio.venuePlanFlag;
  if (!flag || user.roles.includes('SUPER_ADMIN')) return null;
  if (!(await isFeatureEnabled(flag))) return 'FLAG';
  return (await ownsVenueWithFeature(user.id, flag)) ? null : 'PLAN';
}

/** Whether this person may approve, exchange or keep a connection for this resource right now. */
export async function mayConnectTo(user: AuthUser, resource: string): Promise<boolean> {
  if (!mayUseMcpFor(user.roles, resource)) return false;
  const studio = studioOfResource(resource);
  return !studio || (await studioLockFor(studio, user)) === null;
}

const LOCK_MESSAGES: Readonly<Record<StudioLock, (label: string) => string>> = {
  NO_ROLE: (label) => `Your account has no access to ${label}.`,
  FLAG: (label) => `${label} cannot be connected to an AI app right now.`,
  PLAN: (label) => `Connecting an AI app to ${label} needs a venue you own on a plan that includes it.`,
};

/** What a refused call to a locked studio connector is told. */
export const studioLockMessage = (studio: StudioEndpoint, lock: StudioLock): string => LOCK_MESSAGES[lock](studio.label);

/** Why this connector will not open for this person now, when it is a locked studio; null otherwise. */
export async function studioRefusalFor(endpointKey: string, user: AuthUser): Promise<string | null> {
  const studio = findStudioEndpoint(endpointKey);
  if (!studio) return null;
  const lock = await studioLockFor(studio, user);
  return lock ? studioLockMessage(studio, lock) : null;
}
