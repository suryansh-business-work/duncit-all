import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { studioFeatureService } from './studioFeature.service';

/** Only somebody who runs a venue has this menu to tidy, and only their own. */
const owner = (ctx: GraphQLContext) => requireRole(ctx, ['VENUE_OWNER']).id;

export const studioFeatureResolvers = {
  Query: {
    myHiddenVenueOptions: (_p: unknown, _a: unknown, ctx: GraphQLContext) => studioFeatureService.hidden(owner(ctx)),
  },
  Mutation: {
    setMyVenueOption: (_p: unknown, args: { option_key: string; shown: boolean }, ctx: GraphQLContext) =>
      studioFeatureService.setShown(owner(ctx), args.option_key, args.shown),
  },
};
