import type { GraphQLContext } from '@context';
import { gateResolvers } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { planResolvers } from '@modules/venues/venuePlan/venuePlan.gate';
import { venueDeviceService } from './venueDevice.service';
import { venuePairingService, type CreatePairingInput, type DeviceInfoInput } from './venuePairing.service';
import { signedInFirst } from './venueSmart.gate';

/**
 * Paired devices. The owner's calls carry their Duncit session; a manager
 * device's carry `deviceSession`. The three pairing calls a new phone makes
 * carry neither — the code is their proof, and they are rate-limited. The
 * whole map sits behind the Devices flag.
 */

type Session = { deviceSession?: string | null };

const resolvers = {
  Query: {
    venueDevices: (_p: unknown, args: { venue_id: string } & Session, ctx: GraphQLContext) =>
      venueDeviceService.list(ctx, args.venue_id, args.deviceSession),
    previewVenuePairing: (_p: unknown, args: { code: string }, ctx: GraphQLContext) => venuePairingService.preview(ctx, args.code),
  },
  Mutation: {
    createVenuePairingCode: (_p: unknown, args: { input: CreatePairingInput } & Session, ctx: GraphQLContext) =>
      venuePairingService.create(ctx, args.input, args.deviceSession),
    acceptVenuePairing: (_p: unknown, args: { code: string; device: DeviceInfoInput }, ctx: GraphQLContext) =>
      venuePairingService.accept(ctx, args.code, args.device),
    declineVenuePairing: (_p: unknown, args: { code: string }, ctx: GraphQLContext) => venuePairingService.decline(ctx, args.code),
    renameVenueDevice: (_p: unknown, args: { device_id: string; name: string } & Session, ctx: GraphQLContext) =>
      venueDeviceService.rename(ctx, args.device_id, args.name, args.deviceSession),
    setVenueDeviceRole: (_p: unknown, args: { device_id: string; role: string } & Session, ctx: GraphQLContext) =>
      venueDeviceService.setRole(ctx, args.device_id, args.role, args.deviceSession),
    revokeVenueDevice: (_p: unknown, args: { device_id: string } & Session, ctx: GraphQLContext) =>
      venueDeviceService.revoke(ctx, args.device_id, args.deviceSession),
    heartbeatVenueDevice: (_p: unknown, args: { deviceSession: string }) => venueDeviceService.heartbeat(args.deviceSession),
  },
};

/** A new phone proves itself with the pairing code; a heartbeat with the device session it must carry. */
const OPEN_FIELDS = ['previewVenuePairing', 'acceptVenuePairing', 'declineVenuePairing', 'heartbeatVenueDevice'];

/** Pairing one more phone needs the venue's plan to have it; a paired one can always be listed, renamed or removed. */
export const VENUE_DEVICE_PLAN_FIELDS = { [VENUE_SMART_FLAG.DEVICES]: ['createVenuePairingCode', 'setVenueDeviceRole'] } as const;

export const venueDeviceResolvers = signedInFirst(gateResolvers(planResolvers(resolvers, VENUE_DEVICE_PLAN_FIELDS), VENUE_SMART_FLAG.DEVICES), OPEN_FIELDS);
