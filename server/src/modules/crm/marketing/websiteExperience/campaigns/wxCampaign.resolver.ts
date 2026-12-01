import type { GraphQLContext } from '@context';
import { requireHuman, type CaptchaCarrier } from '@modules/platform/captcha/captcha.guard';
import type { TableQueryInput } from '@utils/table-query';
import { readsContacts } from '../../crmAudience/crmAudience.access';
import { may, type WxPermission } from '../shared/wx.access';
import type { AnalyticsInput } from '../shared/wx.figures';
import { logTable } from '../shared/wx.log';
import { versionsOf } from '../shared/wx.records';
import { versionView, calendarDays } from '../shared/wx.view';
import type { WxActor, WxSite } from '../shared/wx.types';
import { campaignAnalytics, campaignTotals } from './wxCampaign.analytics';
import type { CampaignInput } from './wxCampaign.content';
import { leadTable, submitLead, type LeadInput } from './wxCampaign.leads';
import type { WxCampaignDoc } from './wxCampaign.model';
import { websiteCampaignService as service } from './wxCampaign.service';
import { templatesFor } from './wxCampaign.templates';
import { campaignCalendar, campaignOverview, campaignView, templateView } from './wxCampaign.view';

type Ctx = GraphQLContext;
type Versioned = { id: string; expected_version: number };

/** A change answers with the campaign as it is now. */
const change = <A>(permission: WxPermission, run: (args: A, actor: WxActor) => Promise<WxCampaignDoc>) => may(permission, async (args: A, actor) => campaignView(await run(args, actor)));

export const websiteCampaignResolvers = {
  Query: {
    websiteCampaignsTable: may('CAMPAIGN_VIEW', async (a: { query?: TableQueryInput | null }) => {
      const page = await service.table(a.query);
      return { ...page, rows: page.rows.map((row) => campaignView(row)) };
    }),
    websiteCampaign: may('CAMPAIGN_VIEW', async (a: { id: string }) => campaignView(await service.get(a.id))),
    websiteCampaignOverview: may('CAMPAIGN_VIEW', async () => ({ ...(await campaignOverview()), ...(await campaignTotals()) })),
    websiteCampaignCalendar: may('CAMPAIGN_VIEW', (a: { from: string; to: string }) => campaignCalendar(...calendarDays(a.from, a.to))),
    websiteCampaignTemplates: may('CAMPAIGN_VIEW', async (a: { site?: WxSite | null }) => {
      const templates = await templatesFor(a.site);
      return Promise.all(templates.map(templateView));
    }),
    validateWebsiteCampaign: may('CAMPAIGN_VIEW', (a: { id?: string | null; input?: CampaignInput | null }) => service.validate(a.id, a.input)),
    websiteCampaignAnalytics: may('CAMPAIGN_ANALYTICS', (a: { input?: AnalyticsInput | null }) => campaignAnalytics(a.input)),
    websiteCampaignLeadsTable: may('CAMPAIGN_ANALYTICS', (a: { query?: TableQueryInput | null }, _actor, ctx) => leadTable(a.query, readsContacts(ctx))),
    websiteCampaignVersions: may('CAMPAIGN_VIEW', async (a: { id: string }) => {
      const versions = await versionsOf(a.id);
      return Promise.all(versions.map(versionView));
    }),
    websiteCampaignLogsTable: may('CAMPAIGN_VIEW', (a: { query?: TableQueryInput | null }) => logTable('CAMPAIGN', a.query)),
  },
  Mutation: {
    createWebsiteCampaign: change('CAMPAIGN_CREATE', (a: { input: CampaignInput; template?: string | null; client_key?: string | null }, actor) =>
      service.create(a.input, a.template ?? null, a.client_key ?? null, actor)
    ),
    updateWebsiteCampaign: change('CAMPAIGN_EDIT', (a: Versioned & { input: CampaignInput }, actor) => service.update(a.id, a.expected_version, a.input, actor)),
    duplicateWebsiteCampaign: change('CAMPAIGN_CREATE', (a: { id: string; name?: string | null }, actor) => service.duplicate(a.id, a.name ?? null, actor)),
    publishWebsiteCampaign: change('CAMPAIGN_PUBLISH', (a: Versioned & { accept_conflicts?: boolean | null }, actor) =>
      service.publish(a.id, a.expected_version, a.accept_conflicts === true, actor)
    ),
    scheduleWebsiteCampaign: change('CAMPAIGN_PUBLISH', (a: Versioned & { starts_at: string; ends_at?: string | null; accept_conflicts?: boolean | null }, actor) =>
      service.schedule(a.id, a.expected_version, a.starts_at, a.ends_at ?? null, a.accept_conflicts === true, actor)
    ),
    pauseWebsiteCampaign: change('CAMPAIGN_PUBLISH', (a: Versioned, actor) => service.pause(a.id, a.expected_version, actor)),
    resumeWebsiteCampaign: change('CAMPAIGN_PUBLISH', (a: Versioned, actor) => service.resume(a.id, a.expected_version, actor)),
    archiveWebsiteCampaign: change('CAMPAIGN_PUBLISH', (a: Versioned, actor) => service.archive(a.id, a.expected_version, actor)),
    rollbackWebsiteCampaign: change('CAMPAIGN_PUBLISH', (a: Versioned & { to_version: number }, actor) => service.rollback(a.id, a.expected_version, a.to_version, actor)),
    setWebsiteCampaignWinner: change('CAMPAIGN_PUBLISH', (a: Versioned & { variant?: string | null }, actor) => service.setWinner(a.id, a.expected_version, a.variant ?? null, actor)),
    deleteWebsiteCampaignDraft: may('CAMPAIGN_EDIT', (a: { id: string }, actor) => service.deleteDraft(a.id, actor)),
    // Public: a visitor's form. The captcha, the rate limit and the live campaign are the gate.
    submitWebsiteCampaignLead: (_p: unknown, args: { input: LeadInput & CaptchaCarrier }, ctx: Ctx) => {
      requireHuman(ctx, args.input);
      return submitLead(args.input);
    },
  },
};
