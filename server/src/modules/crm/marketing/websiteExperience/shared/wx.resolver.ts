import type { GraphQLContext } from '@context';
import { WxCampaignModel, type WxCampaignDoc } from '../campaigns/wxCampaign.model';
import { WxOccasionModel, type WxOccasionDoc } from '../occasions/wxOccasion.model';
import { permissionsOf, requireAnyView, requireWx, viewPermission } from './wx.access';
import { allConflicts, type Claim } from './wx.conflicts';
import { recordEvents, type WxEventBatch } from './wx.figures';
import { healthOf } from './wx.health';
import { claimOf, liveClaims, liveSet } from './wx.live';
import { draftConfig, previewLink, type DraftInput, type PreviewInput } from './wx.preview';
import { forgetSettings, publicConfig } from './wx.public';
import { occasionWindows } from './wx.schedule';
import { setSafeguards, setSwitch, settingsDoc, settingsView } from './wx.settings';
import { componentsView, sitesView } from './wx.view';
import type { WxKind, WxSafeguards, WxSite } from './wx.types';

type Ctx = GraphQLContext;

/** Drafts and paused records as they would run, beside what does. */
async function draftClaims(now: Date): Promise<Claim[]> {
  const waiting = { state: { $in: ['DRAFT', 'PAUSED'] } };
  const [campaigns, occasions] = await Promise.all([WxCampaignModel.find(waiting).lean<WxCampaignDoc[]>(), WxOccasionModel.find(waiting).lean<WxOccasionDoc[]>()]);
  return [
    ...campaigns.map(({ _id, content }) => claimOf('CAMPAIGN', String(_id), content, [{ starts_at: content.starts_at ?? now, ends_at: content.ends_at }], now)),
    ...occasions.map(({ _id, content }) => claimOf('OCCASION', String(_id), content, occasionWindows(content), now)),
  ];
}

async function conflicts(site: WxSite | null | undefined, includeDrafts: boolean) {
  const now = new Date();
  const claims = [...liveClaims(await liveSet(), now), ...(includeDrafts ? await draftClaims(now) : [])];
  return allConflicts(claims).filter((conflict) => !site || conflict.site === site);
}

/** A preview shows what both systems have, so it asks for the view of each kind it shows. */
function requirePreview(ctx: Ctx, input: { campaign_ids?: unknown[] | null; occasion_ids?: unknown[] | null; campaign?: unknown; occasion?: unknown }): void {
  requireAnyView(ctx);
  if (input.campaign || input.campaign_ids?.length) requireWx(ctx, viewPermission('CAMPAIGN'));
  if (input.occasion || input.occasion_ids?.length) requireWx(ctx, viewPermission('OCCASION'));
}

export const websiteExperienceResolvers = {
  Query: {
    websiteExperienceSites: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireAnyView(ctx);
      return sitesView();
    },
    websiteExperienceComponents: (_p: unknown, a: { kind: WxKind; type?: string | null }, ctx: Ctx) => {
      requireWx(ctx, viewPermission(a.kind));
      return componentsView(a.kind, a.type);
    },
    websiteExperienceActive: async (_p: unknown, a: { site: WxSite; path?: string | null }, ctx: Ctx) => {
      requireAnyView(ctx);
      return JSON.stringify(await publicConfig(a.site, a.path ?? '/'));
    },
    websiteExperienceConflicts: (_p: unknown, a: { site?: WxSite | null; include_drafts?: boolean | null }, ctx: Ctx) => {
      requireAnyView(ctx);
      return conflicts(a.site, a.include_drafts === true);
    },
    websiteExperiencePreview: (_p: unknown, a: { input: PreviewInput }, ctx: Ctx) => {
      requirePreview(ctx, a.input);
      return previewLink(a.input);
    },
    websiteExperienceDraft: (_p: unknown, a: { input: DraftInput }, ctx: Ctx) => {
      requirePreview(ctx, a.input);
      return draftConfig(a.input);
    },
    websiteExperienceHealth: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireAnyView(ctx);
      return healthOf();
    },
    websiteExperienceSettings: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireAnyView(ctx);
      return settingsView(await settingsDoc());
    },
    websiteExperiencePermissions: (_p: unknown, _a: unknown, ctx: Ctx) => permissionsOf(ctx),
  },
  Mutation: {
    setWebsiteExperienceSwitch: async (_p: unknown, a: { kind: WxKind; enabled: boolean; reason: string }, ctx: Ctx) => {
      const saved = await setSwitch(a.kind, a.enabled, a.reason, requireWx(ctx, 'EMERGENCY_SWITCH'));
      forgetSettings();
      return settingsView(saved);
    },
    updateWebsiteExperienceSafeguards: async (_p: unknown, a: { input: WxSafeguards }, ctx: Ctx) => {
      const saved = await setSafeguards(a.input, requireWx(ctx, 'EMERGENCY_SWITCH'));
      forgetSettings();
      return settingsView(saved);
    },
    // Public: what a page showed. Only a visitor who allowed analytics is counted.
    recordWebsiteExperienceEvents: (_p: unknown, a: { input: WxEventBatch }, ctx: Ctx) => (ctx.consent.analytics ? recordEvents(a.input) : true),
  },
};
