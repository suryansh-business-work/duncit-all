import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import { CAMPAIGN_ROLES, requireCampaign, requireLists } from '../campaign.access';
import { launchTime, type ScheduleInput } from '../campaign.resolver';
import { campaign } from '../campaignService';
import type { ContentInput } from './app.content';
import { launchAppCampaign, saveAppCampaign, sendAppTest, type AppCampaignInput } from './app.service';
import { recordAppEvent, type AppEventInput } from './app.tracking';
import { deviceOf } from './app.viewer';

export const campaignAppResolvers = {
  Mutation: {
    saveAppCampaign: async (_p: unknown, args: { input: AppCampaignInput & { schedule: ScheduleInput } }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, CAMPAIGN_ROLES);
      const { schedule, ...input } = args.input;
      await requireLists(ctx, input.channel, [input.audience?.list_id, ...(input.audience?.exclude_list_ids ?? [])]);
      if (input.id) await requireCampaign(ctx, input.channel, input.id);
      const at = launchTime(schedule);
      const id = await saveAppCampaign(input, user.id);
      if (schedule.when !== 'DRAFT') await launchAppCampaign(id, at);
      return campaign(input.channel, id);
    },
    sendAppCampaignTest: (_p: unknown, args: { input: ContentInput['notification'] }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, CAMPAIGN_ROLES);
      return sendAppTest(args.input, user.id);
    },
    recordAppCampaignEvent: (_p: unknown, args: { input: AppEventInput }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return recordAppEvent(args.input, { user_id: user.id, device: deviceOf(ctx) });
    },
  },
};
