import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { SOCIAL_CAMPAIGN_ROLES } from '../campaign.access';
import { launchTime, type ScheduleInput } from '../campaign.resolver';
import { campaign } from '../campaignService';
import { isSocialChannel, type SocialChannel } from '../campaign.types';
import type { SocialCampaignInput } from './social.input';
import { socialCampaignNetworks } from './social.networks';
import { acknowledgeChannelDeleted, acknowledgeDeleted, deletedPostCounts } from './social.presence';
import { socialCampaignInsights } from './social.report';
import { launchSocialCampaign, saveSocialCampaign, socialCampaignById } from './social.service';
import { refreshSocialCampaign } from './social.tick';

const mayUse = (ctx: GraphQLContext) => requireRole(ctx, SOCIAL_CAMPAIGN_ROLES);

/** A campaign that could not be sent out is saved all the same: the refusal names it, so it is changed and not written again. */
function saidOf(campaignId: string) {
  return (error: unknown): never => {
    if (error instanceof GraphQLError) throw new GraphQLError(error.message, { extensions: { ...error.extensions, campaign_id: campaignId } });
    throw error;
  };
}

export const campaignSocialResolvers = {
  Query: {
    socialCampaignNetworks: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      mayUse(ctx);
      return socialCampaignNetworks();
    },
    socialCampaignInsights: (_p: unknown, args: { channel: SocialChannel; id: string }, ctx: GraphQLContext) => {
      mayUse(ctx);
      return socialCampaignInsights(args.channel, args.id);
    },
    socialCampaignDeletedPosts: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      mayUse(ctx);
      return deletedPostCounts();
    },
  },
  Mutation: {
    saveSocialCampaign: async (_p: unknown, args: { input: SocialCampaignInput & { schedule: ScheduleInput } }, ctx: GraphQLContext) => {
      const user = mayUse(ctx);
      const { schedule, ...input } = args.input;
      const at = launchTime(schedule);
      const saved = await saveSocialCampaign(input, user);
      if (schedule.when !== 'DRAFT') await launchSocialCampaign(saved.campaign_id, at, user).catch(saidOf(saved.campaign_id));
      return campaign(saved.channel, saved.campaign_id);
    },
    refreshSocialCampaignInsights: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      mayUse(ctx);
      const { channel } = await refreshSocialCampaign(args.id);
      return socialCampaignInsights(channel, args.id);
    },
    acknowledgeSocialCampaignDeletions: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = mayUse(ctx);
      const { channel } = await socialCampaignById(args.id);
      await acknowledgeDeleted(args.id, user.id);
      return socialCampaignInsights(channel, args.id);
    },
    acknowledgeSocialChannelDeletions: (_p: unknown, args: { channel: string }, ctx: GraphQLContext) => {
      const user = mayUse(ctx);
      if (!isSocialChannel(args.channel)) throw new GraphQLError('Deleted posts are kept only for the social networks.', { extensions: { code: 'BAD_USER_INPUT', field: 'channel' } });
      return acknowledgeChannelDeleted(args.channel, user.id);
    },
  },
};
