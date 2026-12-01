import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { commissionOfferService } from './commissionOffer.service';

export const commissionOfferResolvers = {
  Query: {
    // Scoped to the caller: whose offers is never an argument.
    myCommissionOffers: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return commissionOfferService.mine(user.id);
    },
  },
};
