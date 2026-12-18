import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { hasRole, requireAuth, requireRole } from '@middleware/rbac';
import { consoleEditors, consoleGovernors } from '@modules/portals/console-access';
import { managedVenue } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { venuePlanPrices } from './venuePlan.prices';
import { venuePlanService } from './venuePlan.service';
import { venuePlanUsage } from './venuePlan.usage';

const VENUES_TEAM = consoleEditors('VENUE');
/** Recording money starts a paid plan, so the console role alone is not enough. */
const MONEY_RECORDERS = consoleGovernors('VENUE');
/** Plan prices are national, so they have one owner. */
const PRICE_EDITORS = ['SUPER_ADMIN'];
const MAX_RANGE_MS = 400 * 24 * 60 * 60 * 1000;

interface VenueArgs {
  venue_id: string;
}

interface InputArgs {
  input: VenueArgs & Record<string, unknown>;
}

/** The venue's owner, or the Venues console. */
async function ownerOrTeam(ctx: GraphQLContext, venueId: string) {
  const user = requireAuth(ctx);
  await managedVenue(user.id, hasRole(user, VENUES_TEAM), venueId);
}

/** Only the owner pays online: staff record money they received instead. */
async function ownerOf(ctx: GraphQLContext, venueId: string) {
  const user = requireAuth(ctx);
  await managedVenue(user.id, false, venueId);
  return user;
}

function period(from: string, to: string) {
  const start = new Date(from);
  const end = new Date(to);
  const length = end.getTime() - start.getTime();
  // A date that cannot be read makes `length` NaN, which fails both checks.
  if (!(length >= 0 && length <= MAX_RANGE_MS)) {
    throw new GraphQLError('Choose a period of up to 400 days', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return { start, end };
}

export const venuePlanResolvers = {
  Query: {
    venuePlans: () => venuePlanPrices.list(),
    venuePlanStatus: async (_p: unknown, args: VenueArgs, ctx: GraphQLContext) => {
      await ownerOrTeam(ctx, args.venue_id);
      return venuePlanService.status(args.venue_id);
    },
    venuePlanQuote: async (_p: unknown, args: InputArgs, ctx: GraphQLContext) => {
      await ownerOrTeam(ctx, args.input.venue_id);
      return venuePlanService.quote(args.input);
    },
    venuePlanPurchases: async (_p: unknown, args: VenueArgs, ctx: GraphQLContext) => {
      await ownerOrTeam(ctx, args.venue_id);
      return venuePlanService.history(args.venue_id);
    },
    venuePlanUsage: async (_p: unknown, args: VenueArgs & { from: string; to: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, VENUES_TEAM);
      const { start, end } = period(args.from, args.to);
      return venuePlanUsage(await managedVenue(user.id, true, args.venue_id), start, end);
    },
  },
  Mutation: {
    chooseVenuePlan: async (_p: unknown, args: InputArgs, ctx: GraphQLContext) => {
      await ownerOrTeam(ctx, args.input.venue_id);
      return venuePlanService.choose(args.input);
    },
    startVenuePlanPurchase: async (_p: unknown, args: InputArgs, ctx: GraphQLContext) => {
      const user = await ownerOf(ctx, args.input.venue_id);
      return venuePlanService.startOnline(args.input, user.id);
    },
    confirmVenuePlanPurchase: async (_p: unknown, args: { input: { purchase_id: string } }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      const purchase = await venuePlanService.purchase(args.input.purchase_id);
      await ownerOf(ctx, purchase.venue_id.toHexString());
      return venuePlanService.confirmOnline(args.input);
    },
    recordVenuePlanPayment: async (_p: unknown, args: InputArgs, ctx: GraphQLContext) => {
      const user = requireRole(ctx, MONEY_RECORDERS);
      await managedVenue(user.id, true, args.input.venue_id);
      return venuePlanService.recordPayment(args.input, user.id);
    },
    updateVenuePlanPrice: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, PRICE_EDITORS);
      return venuePlanPrices.update(args.input, user.id);
    },
  },
};
