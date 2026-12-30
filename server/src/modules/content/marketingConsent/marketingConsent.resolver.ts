import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import { CAMPAIGN_ROLES, WHATSAPP_CAMPAIGN_ROLES } from '@modules/crm/marketing/campaigns/campaign.access';
import { addressConsentService } from './addressConsent.service';
import type { ConsentChannel } from './agreedAddresses';
import { marketingConsentService, type MarketingChannel } from './marketingConsent.service';

/** Who may write to a channel may look up and record its consent. */
const requireTeam = (ctx: GraphQLContext, channel: unknown) => requireRole(ctx, channel === 'WHATSAPP' ? WHATSAPP_CAMPAIGN_ROLES : CAMPAIGN_ROLES);

/** The `my` pair act on the caller alone: neither takes whose choice it is. */
export const marketingConsentResolvers = {
  Query: {
    myMarketingConsents: (_p: unknown, _a: unknown, ctx: GraphQLContext) => marketingConsentService.mine(requireAuth(ctx).id),
    addressConsent: (_p: unknown, args: { channel: ConsentChannel; address: string }, ctx: GraphQLContext) => {
      requireTeam(ctx, args.channel);
      return addressConsentService.lookup(args.channel, args.address);
    },
  },
  Mutation: {
    setMyMarketingConsent: (_p: unknown, args: { channel: MarketingChannel; agreed: boolean }, ctx: GraphQLContext) =>
      marketingConsentService.set(requireAuth(ctx).id, args.channel, args.agreed),
    recordAddressConsent: (_p: unknown, args: { input: { channel?: unknown } }, ctx: GraphQLContext) => {
      const user = requireTeam(ctx, args.input?.channel);
      return addressConsentService.record(args.input, user.id);
    },
  },
};
