import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { marketingConsentService, type MarketingChannel } from './marketingConsent.service';

/** Both act on the caller alone: neither takes whose choice it is. */
export const marketingConsentResolvers = {
  Query: {
    myMarketingConsents: (_p: unknown, _a: unknown, ctx: GraphQLContext) => marketingConsentService.mine(requireAuth(ctx).id),
  },
  Mutation: {
    setMyMarketingConsent: (_p: unknown, args: { channel: MarketingChannel; agreed: boolean }, ctx: GraphQLContext) =>
      marketingConsentService.set(requireAuth(ctx).id, args.channel, args.agreed),
  },
};
