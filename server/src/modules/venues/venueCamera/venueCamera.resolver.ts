import type { GraphQLContext } from '@context';
import { gateResolvers } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { signedInFirst } from '@modules/venues/venueDevice/venueSmart.gate';
import { planResolvers } from '@modules/venues/venuePlan/venuePlan.gate';
import { venueCameraConfigService } from './venueCamera.config';
import { venueCameraService } from './venueCamera.service';
import type { SourceInput } from './venueCamera.validate';
import { venueFootfallService } from './venueFootfall.service';
import { venueOccupancyService } from './venueOccupancy.service';

/**
 * Cameras, footfall and table occupancy. Camera set-up is checked against the
 * camera kind's flag inside the service (the kind is in the input); counts,
 * occupancy and reports have their own flags here. The counter lease follows the
 * camera's purpose: FOOTFALL for an entry camera, TABLE_MONITORING for a table camera.
 */

type Session = { deviceSession?: string | null };
type ById = { id: string } & Session;

const resolvers = {
  Query: {
    venueCameraSources: (_p: unknown, args: { venue_id: string; kind?: string | null } & Session, ctx: GraphQLContext) =>
      venueCameraService.list(ctx, args.venue_id, args.kind, args.deviceSession),
    venueCameraSource: (_p: unknown, args: ById, ctx: GraphQLContext) => venueCameraService.get(ctx, args.id, args.deviceSession),
    venueFootfall: (
      _p: unknown,
      args: { venue_id: string; source_id?: string | null; from: string; to: string; tz?: string | null } & Session,
      ctx: GraphQLContext
    ) => venueFootfallService.read(ctx, args, args.deviceSession),
    venueFloorStats: (_p: unknown, args: { venue_id: string; from: string; to: string } & Session, ctx: GraphQLContext) =>
      venueOccupancyService.floorStats(ctx, args, args.deviceSession),
  },
  Mutation: {
    saveVenueCameraSource: (_p: unknown, args: { input: SourceInput } & Session, ctx: GraphQLContext) =>
      venueCameraService.save(ctx, args.input, args.deviceSession),
    deleteVenueCameraSource: (_p: unknown, args: ById, ctx: GraphQLContext) => venueCameraService.remove(ctx, args.id, args.deviceSession),
    setVenueCameraLine: (_p: unknown, args: ById & { line?: unknown }, ctx: GraphQLContext) =>
      venueCameraConfigService.setLine(ctx, args.id, args.line, args.deviceSession),
    setVenueTableZones: (_p: unknown, args: ById & { zones: unknown }, ctx: GraphQLContext) =>
      venueCameraConfigService.setZones(ctx, args.id, args.zones, args.deviceSession),
    setVenueCameraSettings: (_p: unknown, args: ById & { settings: unknown }, ctx: GraphQLContext) =>
      venueCameraConfigService.setSettings(ctx, args.id, args.settings, args.deviceSession),
    setVenueCameraStatus: (_p: unknown, args: ById & { status: string }, ctx: GraphQLContext) =>
      venueCameraConfigService.setStatus(ctx, args.id, args.status, args.deviceSession),
    claimVenueCameraCounter: (_p: unknown, args: ById, ctx: GraphQLContext) => venueCameraConfigService.claimCounter(ctx, args.id, args.deviceSession),
    releaseVenueCameraCounter: (_p: unknown, args: ById, ctx: GraphQLContext) =>
      venueCameraConfigService.releaseCounter(ctx, args.id, args.deviceSession),
    recordVenueFootfall: (_p: unknown, args: { deviceSession: string; source_id: string; batch_id: string; events: unknown }) =>
      venueFootfallService.record(args.deviceSession, args.source_id, args.batch_id, args.events),
    reportVenueStreamGap: (_p: unknown, args: { deviceSession: string; source_id: string; from: string; to: string }) =>
      venueFootfallService.reportGap(args.deviceSession, args.source_id, args.from, args.to),
    reportVenueTableOccupancy: (_p: unknown, args: { deviceSession: string; source_id: string; updates: unknown }) =>
      venueOccupancyService.report(args.deviceSession, args.source_id, args.updates),
  },
};

export const VENUE_CAMERA_FLAG_FIELDS = {
  [VENUE_SMART_FLAG.FOOTFALL]: ['recordVenueFootfall', 'reportVenueStreamGap', 'venueFootfall'],
  [VENUE_SMART_FLAG.TABLE_MONITORING]: ['reportVenueTableOccupancy'],
  [VENUE_SMART_FLAG.REPORTS]: ['venueFloorStats'],
} as const;

/** A camera device’s own reports: its session is required and is all they go by. */
const OPEN_FIELDS = ['recordVenueFootfall', 'reportVenueStreamGap', 'reportVenueTableOccupancy'];

/**
 * What the venue's plan must have: setting a camera up, and taking its counter,
 * without which no count is accepted. Both camera kinds, footfall and table
 * monitoring are sold together, so one flag stands for them.
 */
export const VENUE_CAMERA_PLAN_FIELDS = {
  [VENUE_SMART_FLAG.PHONE_CAMERAS]: [
    'saveVenueCameraSource',
    'setVenueCameraLine',
    'setVenueTableZones',
    'setVenueCameraSettings',
    'claimVenueCameraCounter',
  ],
  [VENUE_SMART_FLAG.REPORTS]: ['venueFloorStats'],
} as const;

const gated = Object.entries(VENUE_CAMERA_FLAG_FIELDS).reduce(
  (map, [flag, fields]) => gateResolvers(map, flag, { fields }),
  planResolvers(resolvers, VENUE_CAMERA_PLAN_FIELDS)
);

export const venueCameraResolvers = signedInFirst(gated, OPEN_FIELDS);
