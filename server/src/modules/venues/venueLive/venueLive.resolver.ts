import type { GraphQLContext } from '@context';
import { signedInFirst } from '@modules/venues/venueDevice/venueSmart.gate';
import { venueLiveService } from './venueLive.service';

type Args = { venue_id: string; deviceSession?: string | null };

/** The live view's one setting. Watching itself runs on the `/venue-live` socket (venueLive.socket). */
export const venueLiveResolvers = signedInFirst({
  Query: {
    venueLiveSettings: (_p: unknown, args: Args, ctx: GraphQLContext) => venueLiveService.settings(ctx, args.venue_id, args.deviceSession),
  },
  Mutation: {
    setVenueLiveMode: (_p: unknown, args: Args & { mode: string }, ctx: GraphQLContext) =>
      venueLiveService.setMode(ctx, args.venue_id, args.mode, args.deviceSession),
  },
});
