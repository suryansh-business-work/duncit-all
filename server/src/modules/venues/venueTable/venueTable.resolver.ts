import type { GraphQLContext } from '@context';
import { gateResolvers } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { signedInFirst } from '@modules/venues/venueDevice/venueSmart.gate';
import { planResolvers } from '@modules/venues/venuePlan/venuePlan.gate';
import { venueStaffTaskService } from './venueStaffTask.service';
import { venueTableGuestService } from './venueTable.guest';
import { venueTableService, type SaveTableInput } from './venueTable.service';

/**
 * Tables, the guest's QR calls and the staff's tasks — each behind its own
 * Venue Smart flag. The owner's calls carry their Duncit session; a device's
 * carry `deviceSession`; the guest's two carry the table's QR token only.
 */

type Session = { deviceSession?: string | null };
type ById = { id: string } & Session;

const resolvers = {
  Query: {
    venueTables: (_p: unknown, args: { venue_id: string; floor?: string | null } & Session, ctx: GraphQLContext) =>
      venueTableService.list(ctx, args.venue_id, args.floor, args.deviceSession),
    venueTable: (_p: unknown, args: ById, ctx: GraphQLContext) => venueTableService.get(ctx, args.id, args.deviceSession),
    venueTableQrCode: (_p: unknown, args: ById, ctx: GraphQLContext) => venueTableService.qrCode(ctx, args.id, args.deviceSession),
    venueTableByQr: (_p: unknown, args: { qr_token: string }) => venueTableGuestService.byQr(args.qr_token),
    venueStaffTasks: (_p: unknown, args: { venue_id: string; status?: string | null } & Session, ctx: GraphQLContext) =>
      venueStaffTaskService.list(ctx, args.venue_id, args.status, args.deviceSession),
  },
  Mutation: {
    saveVenueTable: (_p: unknown, args: { input: SaveTableInput } & Session, ctx: GraphQLContext) =>
      venueTableService.save(ctx, args.input, args.deviceSession),
    deleteVenueTable: (_p: unknown, args: ById, ctx: GraphQLContext) => venueTableService.remove(ctx, args.id, args.deviceSession),
    setVenueTableStatus: (_p: unknown, args: ById & { status: string }, ctx: GraphQLContext) =>
      venueTableService.setStatus(ctx, args.id, args.status, args.deviceSession),
    rotateVenueTableQr: (_p: unknown, args: ById, ctx: GraphQLContext) => venueTableService.rotateQr(ctx, args.id, args.deviceSession),
    callVenueStaff: (_p: unknown, args: { qr_token: string }) => venueTableGuestService.callStaff(args.qr_token),
    acceptVenueStaffTask: (_p: unknown, args: ById, ctx: GraphQLContext) => venueStaffTaskService.accept(ctx, args.id, args.deviceSession),
    completeVenueStaffTask: (_p: unknown, args: ById, ctx: GraphQLContext) => venueStaffTaskService.complete(ctx, args.id, args.deviceSession),
  },
};

export const VENUE_TABLE_FLAG_FIELDS = {
  [VENUE_SMART_FLAG.TABLES]: ['venueTables', 'venueTable', 'saveVenueTable', 'deleteVenueTable', 'setVenueTableStatus', 'rotateVenueTableQr'],
  [VENUE_SMART_FLAG.TABLE_QR]: ['venueTableQrCode', 'venueTableByQr', 'callVenueStaff'],
  [VENUE_SMART_FLAG.STAFF_TASKS]: ['venueStaffTasks', 'acceptVenueStaffTask', 'completeVenueStaffTask'],
} as const;

/** The guest at the table: the QR token on it is their proof. */
const OPEN_FIELDS = ['venueTableByQr', 'callVenueStaff'];

/** What the venue's plan must have: adding and changing tables, and their QR cards. The guest's two calls check it in venueTable.guest. */
export const VENUE_TABLE_PLAN_FIELDS = {
  [VENUE_SMART_FLAG.TABLES]: ['saveVenueTable', 'setVenueTableStatus'],
  [VENUE_SMART_FLAG.TABLE_QR]: ['venueTableQrCode', 'rotateVenueTableQr'],
} as const;

const gated = Object.entries(VENUE_TABLE_FLAG_FIELDS).reduce(
  (map, [flag, fields]) => gateResolvers(map, flag, { fields }),
  planResolvers(resolvers, VENUE_TABLE_PLAN_FIELDS)
);

export const venueTableResolvers = signedInFirst(gated, OPEN_FIELDS);
