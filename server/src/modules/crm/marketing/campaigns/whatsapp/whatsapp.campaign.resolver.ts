import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { CAMPAIGN_SETTINGS_ROLES, WHATSAPP_CAMPAIGN_ROLES, requireCampaign, requireLists } from '../campaign.access';
import { launchTime, type ScheduleInput } from '../campaign.resolver';
import { campaign } from '../campaignService';
import { syncCampaign } from './whatsapp.outcomes';
import { applyObserved, daysOf, updateRates, whatsappRates } from './whatsapp.rates';
import { estimateWhatsapp, launchWhatsappCampaign, saveWhatsappCampaign, whatsappCampaignById, type WhatsappCampaignInput } from './whatsapp.service';
import { observedRates, walletView } from './whatsapp.wallet';
import { trackedBase } from './whatsapp.links';
import { sendWhatsappTest, type WhatsappTestInput } from './whatsapp.tryout';

const mayUse = (ctx: GraphQLContext) => requireRole(ctx, WHATSAPP_CAMPAIGN_ROLES);
/** Rates are money: the seats that run campaigns may read them, the ones that answer for them may change them. */
const maySetRates = (ctx: GraphQLContext) => requireRole(ctx, [...CAMPAIGN_SETTINGS_ROLES, 'COMMUNICATIONS_MANAGER']);

export const campaignWhatsappResolvers = {
  Query: {
    whatsappWallet: (_p: unknown, args: { fresh?: boolean | null }, ctx: GraphQLContext) => {
      mayUse(ctx);
      return walletView(args.fresh ?? false);
    },
    whatsappEstimate: (_p: unknown, args: { wa_campaign_name: string; messages: number }, ctx: GraphQLContext) => {
      mayUse(ctx);
      return estimateWhatsapp(args.wa_campaign_name, args.messages);
    },
    whatsappRates: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      mayUse(ctx);
      return whatsappRates();
    },
    whatsappObservedRates: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      mayUse(ctx);
      return observedRates(daysOf(args.days));
    },
    whatsappTrackedBase: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      mayUse(ctx);
      return trackedBase();
    },
  },
  Mutation: {
    saveWhatsappCampaign: async (_p: unknown, args: { input: WhatsappCampaignInput & { schedule: ScheduleInput } }, ctx: GraphQLContext) => {
      const user = mayUse(ctx);
      const { schedule, ...input } = args.input;
      await requireLists(ctx, 'WHATSAPP', [input.audience?.list_id, ...(input.audience?.exclude_list_ids ?? [])]);
      if (input.id) await requireCampaign(ctx, 'WHATSAPP', input.id);
      const at = launchTime(schedule);
      const saved = await saveWhatsappCampaign(input, user.id);
      if (schedule.when !== 'DRAFT') await launchWhatsappCampaign(saved.campaign_id, at);
      return campaign('WHATSAPP', saved.campaign_id);
    },
    sendWhatsappCampaignTest: (_p: unknown, args: { input: WhatsappTestInput }, ctx: GraphQLContext) => {
      mayUse(ctx);
      return sendWhatsappTest(args.input);
    },
    updateWhatsappRates: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      maySetRates(ctx);
      return updateRates(args.input);
    },
    applyObservedWhatsappRates: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      maySetRates(ctx);
      return applyObserved(args.days);
    },
    syncWhatsappCampaign: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      await requireCampaign(ctx, 'WHATSAPP', args.id);
      await syncCampaign(await whatsappCampaignById(args.id));
      return campaign('WHATSAPP', args.id);
    },
  },
};
