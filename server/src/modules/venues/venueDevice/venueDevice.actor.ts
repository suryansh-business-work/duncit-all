import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { hasRole, requireAuth } from '@middleware/rbac';
import { consoleEditors } from '@modules/portals/console-access';
import { assertPlanForCall } from '@modules/venues/venuePlan/venuePlan.gate';
import { managedVenue } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { VENUE_DEVICE_FORBIDDEN, deviceRoleCan, type VenueDevicePower, type VenueDeviceRole } from './venueDevice.constants';
import { openDeviceSession } from './venueDevice.session';
import { sessionArg } from './venueSmart.shared';

/**
 * Who is acting on a venue in Venue Smart: the venue's owner (or a Venues
 * console editor) on their own Duncit session, or a paired device on its
 * device session. Every Venue Smart resolver — and the POS — asks here first.
 */
export interface VenueActor {
  kind: 'OWNER' | 'DEVICE';
  venueId: string;
  deviceId?: string;
  /** The owner's (or staff member's) user id; absent for a device. */
  userId?: string;
  /** 'OWNER' for a person; the device's role for a device. */
  role: 'OWNER' | VenueDeviceRole;
  /** A Venues console editor acting on a venue that is not theirs. */
  staff?: boolean;
  /** What a change log or a task shows as the actor: "Owner", "Duncit staff" or the device's name. */
  label: string;
}

const VENUE_EDIT = consoleEditors('VENUE');

const forbidden = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: VENUE_DEVICE_FORBIDDEN } });
};

const powersOf = (power: VenueDevicePower | readonly VenueDevicePower[]): readonly VenueDevicePower[] =>
  typeof power === 'string' ? [power] : power;

/** A device on its session, checked against the venue it asks about and the power it needs. */
async function deviceActor(session: string, venueId: string | null, power: readonly VenueDevicePower[]): Promise<VenueActor> {
  const device = await openDeviceSession(session);
  const deviceVenue = device.venue_id.toHexString();
  if (venueId !== null && deviceVenue !== venueId) return forbidden('This device is not paired with this venue');
  if (power.length > 0 && !power.some((each) => deviceRoleCan(device.role, each))) return forbidden('This device cannot do that');
  await assertPlanForCall(deviceVenue);
  return { kind: 'DEVICE', venueId: deviceVenue, deviceId: device._id.toHexString(), role: device.role, label: device.name };
}

/**
 * The actor for one venue: the device when a device session is passed (it
 * must hold at least one of `power`), else the signed-in owner or a Venues
 * console editor, who hold every power. Refuses with UNAUTHENTICATED (no
 * session at all), VENUE_DEVICE_SESSION_ENDED, VENUE_DEVICE_FORBIDDEN, or
 * FORBIDDEN / NOT_FOUND for a venue that is not the person's. Only then is the
 * venue's plan checked (planResolvers): VENUE_PLAN_REQUIRED.
 */
export async function requireVenueActor(
  ctx: GraphQLContext,
  venueId: string | Types.ObjectId,
  deviceSession: string | null | undefined,
  power: VenueDevicePower | readonly VenueDevicePower[]
): Promise<VenueActor> {
  const venue = String(venueId);
  const session = sessionArg(deviceSession);
  if (session) return deviceActor(session, venue, powersOf(power));
  const user = requireAuth(ctx);
  const isAdmin = hasRole(user, VENUE_EDIT);
  const owned = await managedVenue(user.id, isAdmin, venue);
  const isOwner = String(owned.owner_user_id) === user.id;
  const ownedId = owned._id.toHexString();
  await assertPlanForCall(ownedId);
  return { kind: 'OWNER', venueId: ownedId, userId: user.id, role: 'OWNER', ...(isOwner ? { label: 'Owner' } : { staff: true, label: 'Duncit staff' }) };
}

/** A device acting on its own venue — for the calls only a device makes (heartbeats, counts, occupancy). */
export async function requireDeviceActor(
  deviceSession: string | null | undefined,
  power: VenueDevicePower | readonly VenueDevicePower[]
): Promise<VenueActor> {
  return deviceActor(sessionArg(deviceSession) ?? '', null, powersOf(power));
}
