import { GraphQLError } from 'graphql';
import type { AuthUser, GraphQLContext } from '@context';
import { assertScope, requireRole } from '@middleware/rbac';
import { UserModel } from '@modules/access/user/user.model';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import type { TableQueryInput } from '@utils/table-query';
import { readsContacts } from '../crmAudience/crmAudience.access';
import type { AudienceLeadType } from '../crmAudience/crmAudience.types';
import { CAMPAIGN_ROLES, CAMPAIGN_SETTINGS_ROLES, SOCIAL_CAMPAIGN_ROLES, WHATSAPP_CAMPAIGN_ROLES, requireCampaign, requireChannel, requireLists, requireRecipients, visibleChannels } from './campaign.access';
import { audiencePeople, type AudiencePart } from './campaignAudiencePeople';
import { checkAudience, type CheckInput } from './campaignCheck';
import { campaignDashboard } from './campaignDashboard';
import { accountKeys, leadKeys, personCampaignEvents, personCampaignSummary, personCampaigns, personEvents } from './campaignHistory';
import { accountNames } from './campaignNames';
import { audienceFromCampaign, campaign, campaignDetail, campaignsTable, recipient, recipientsCsv, recipientsTable } from './campaignService';
import { campaignSettings, updateCampaignSettings } from './campaignSettings.service';
import { storeOf } from './campaignStores';
import type { CampaignAction, RecipientFilter } from './campaignStore';
import { bad } from './campaign.input';
import type { CampaignChannel } from './campaign.types';
import { emailVariables, launchEmailCampaign, previewEmail, saveEmailCampaign, sendEmailTest, type EmailCampaignInput } from './email/email.service';

export interface ScheduleInput {
  when: 'DRAFT' | 'NOW' | 'LATER';
  at?: string | null;
}

interface Ref {
  channel: CampaignChannel;
  id: string;
}

/** When a launch is for: null is now. */
export function launchTime(schedule: ScheduleInput): Date | null {
  if (schedule.when !== 'LATER') return null;
  const at = new Date(schedule.at ?? '');
  if (Number.isNaN(at.getTime())) throw bad('Pick when to send it', 'schedule');
  if (at.getTime() <= Date.now()) throw bad('That time has passed. Pick a later one, or send it now.', 'schedule');
  return at;
}

/** Who may open a person's page in the Admin console, held to the city or zones they run. */
const ADMIN_USER_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER', 'MARKETING_MANAGER'];

async function requireUserPage(ctx: GraphQLContext, userId: string) {
  requireRole(ctx, ADMIN_USER_ROLES);
  const keys = await accountKeys(userId);
  const place = await UserModel.findById(userId).select('profile.city profile.zone').lean<{ profile?: { city?: string | null; zone?: string | null } }>();
  assertScope(ctx, { city: place?.profile?.city, zone: place?.profile?.zone });
  return keys;
}

function requireLeadPage(ctx: GraphQLContext, leadType: AudienceLeadType, leadId: string) {
  requireRole(ctx, CRM_RW);
  return leadKeys(leadType, leadId);
}

/** Do one thing to a campaign its state allows, and answer with how it now stands. */
async function act(ctx: GraphQLContext, { channel, id }: Ref, action: CampaignAction, run: (by: AuthUser) => Promise<void> | undefined) {
  const by = await requireCampaign(ctx, channel, id);
  const now = await campaign(channel, id);
  if (!now.actions.includes(action)) throw new GraphQLError('That cannot be done with this campaign as it stands', { extensions: { code: 'BAD_USER_INPUT' } });
  await run(by);
  return campaign(channel, id);
}

const ownerOf = async (user: AuthUser) => ({ id: user.id, name: (await accountNames([user.id])).get(user.id) || user.email || user.id });

/** An audience is looked into by a seat that may send to it. */
async function requireAudience(ctx: GraphQLContext, { channel, audience }: CheckInput): Promise<void> {
  requireChannel(ctx, channel);
  await requireLists(ctx, channel, [audience.list_id, ...(audience.exclude_list_ids ?? [])]);
}

export const campaignResolvers = {
  PersonCampaign: {
    // Read only when a row is opened.
    events: (row: { id: string }) => personEvents(row.id),
  },
  Query: {
    campaignAudienceCheck: async (_p: unknown, args: CheckInput, ctx: GraphQLContext) => {
      await requireAudience(ctx, args);
      return checkAudience(args);
    },
    campaignAudiencePeople: async (_p: unknown, { part, query, ...args }: CheckInput & { part: AudiencePart; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      await requireAudience(ctx, args);
      return audiencePeople(args, part, query, !readsContacts(ctx));
    },
    campaignsTable: (_p: unknown, args: { channels?: CampaignChannel[] | null; list_id?: string | null; query?: TableQueryInput | null; deleted_only?: boolean | null }, ctx: GraphQLContext) =>
      campaignsTable(visibleChannels(ctx, args.channels), args.query, args.list_id, { deletedOnly: args.deleted_only === true }),
    campaignDetail: (_p: unknown, args: Ref, ctx: GraphQLContext) => {
      requireChannel(ctx, args.channel);
      return campaignDetail(args.channel, args.id);
    },
    campaignRecipientsTable: async (_p: unknown, args: Ref & { which?: RecipientFilter | null; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      const { masked } = await requireRecipients(ctx, args.channel, args.id);
      return recipientsTable(args.channel, args.id, args.which ?? 'ALL', args.query, masked);
    },
    campaignRecipient: async (_p: unknown, args: Ref & { recipient_id: string }, ctx: GraphQLContext) => {
      const { masked } = await requireRecipients(ctx, args.channel, args.id);
      return recipient(args.channel, args.id, args.recipient_id, masked);
    },
    campaignRecipientsCsv: async (_p: unknown, args: Ref & { which?: RecipientFilter | null }, ctx: GraphQLContext) => {
      const { masked } = await requireRecipients(ctx, args.channel, args.id);
      return recipientsCsv(args.channel, args.id, args.which ?? 'ALL', masked);
    },
    campaignDashboard: (_p: unknown, args: { from: string; to: string; channels?: CampaignChannel[] | null }, ctx: GraphQLContext) =>
      campaignDashboard({ from: args.from, to: args.to, channels: visibleChannels(ctx, args.channels) }),
    campaignSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, [...WHATSAPP_CAMPAIGN_ROLES, ...SOCIAL_CAMPAIGN_ROLES]);
      return campaignSettings();
    },
    previewEmailCampaign: (_p: unknown, args: { input: EmailCampaignInput }, ctx: GraphQLContext) => {
      requireRole(ctx, CAMPAIGN_ROLES);
      return previewEmail(args.input);
    },
    emailCampaignVariables: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, CAMPAIGN_ROLES);
      return emailVariables();
    },
    userCampaigns: async (_p: unknown, args: { user_id: string; channels?: CampaignChannel[] | null; query?: TableQueryInput | null }, ctx: GraphQLContext) =>
      personCampaigns(await requireUserPage(ctx, args.user_id), args.query, args.channels, false),
    userCampaignSummary: async (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => personCampaignSummary(await requireUserPage(ctx, args.user_id)),
    userCampaignEvents: async (_p: unknown, args: { user_id: string; recipient_id: string }, ctx: GraphQLContext) =>
      personCampaignEvents(await requireUserPage(ctx, args.user_id), args.recipient_id),
    leadCampaigns: async (_p: unknown, args: { lead_type: AudienceLeadType; lead_id: string; channels?: CampaignChannel[] | null; query?: TableQueryInput | null }, ctx: GraphQLContext) =>
      personCampaigns(await requireLeadPage(ctx, args.lead_type, args.lead_id), args.query, args.channels, !readsContacts(ctx)),
    leadCampaignSummary: async (_p: unknown, args: { lead_type: AudienceLeadType; lead_id: string }, ctx: GraphQLContext) =>
      personCampaignSummary(await requireLeadPage(ctx, args.lead_type, args.lead_id)),
    leadCampaignEvents: async (_p: unknown, args: { lead_type: AudienceLeadType; lead_id: string; recipient_id: string }, ctx: GraphQLContext) =>
      personCampaignEvents(await requireLeadPage(ctx, args.lead_type, args.lead_id), args.recipient_id),
  },
  Mutation: {
    saveEmailCampaign: async (_p: unknown, args: { input: EmailCampaignInput & { schedule: ScheduleInput } }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, CAMPAIGN_ROLES);
      const { schedule, ...input } = args.input;
      await requireLists(ctx, 'EMAIL', [input.audience?.list_id, ...(input.audience?.exclude_list_ids ?? [])]);
      if (input.id) await requireCampaign(ctx, 'EMAIL', input.id);
      const at = launchTime(schedule);
      const saved = await saveEmailCampaign(input, user.id);
      if (schedule.when !== 'DRAFT') await launchEmailCampaign(saved.campaign_id, at);
      return campaign('EMAIL', saved.campaign_id);
    },
    sendEmailCampaignTest: (_p: unknown, args: { input: EmailCampaignInput; to?: string[] | null }, ctx: GraphQLContext) => {
      requireRole(ctx, CAMPAIGN_ROLES);
      return sendEmailTest(args.input, args.to);
    },
    launchCampaign: (_p: unknown, args: Ref & { schedule: ScheduleInput }, ctx: GraphQLContext) => {
      requireChannel(ctx, args.channel);
      const at = launchTime(args.schedule);
      return act(ctx, args, 'LAUNCH', (by) => storeOf(args.channel).launch(args.id, at, by));
    },
    pauseCampaign: (_p: unknown, args: Ref, ctx: GraphQLContext) => act(ctx, args, 'PAUSE', () => storeOf(args.channel).pause?.(args.id)),
    resumeCampaign: (_p: unknown, args: Ref, ctx: GraphQLContext) => act(ctx, args, 'RESUME', () => storeOf(args.channel).resume?.(args.id)),
    cancelCampaign: (_p: unknown, args: Ref, ctx: GraphQLContext) => act(ctx, args, 'CANCEL', (by) => storeOf(args.channel).cancel(args.id, by)),
    endCampaign: (_p: unknown, args: Ref, ctx: GraphQLContext) => act(ctx, args, 'END', () => storeOf(args.channel).end?.(args.id)),
    retryCampaign: (_p: unknown, args: Ref, ctx: GraphQLContext) => act(ctx, args, 'RETRY', (by) => storeOf(args.channel).retry?.(args.id, by)),
    deleteCampaign: async (_p: unknown, args: Ref, ctx: GraphQLContext) => {
      await requireCampaign(ctx, args.channel, args.id);
      await storeOf(args.channel).remove(args.id);
      return true;
    },
    createAudienceFromCampaign: async (_p: unknown, args: Ref & { which: RecipientFilter; name: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, CAMPAIGN_ROLES);
      await requireRecipients(ctx, args.channel, args.id);
      return audienceFromCampaign(args.channel, args.id, args.which, args.name, await ownerOf(user));
    },
    updateCampaignSettings: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, CAMPAIGN_SETTINGS_ROLES);
      return updateCampaignSettings(args.input);
    },
  },
};
