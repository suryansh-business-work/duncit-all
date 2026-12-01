import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { MCP_CLIENT_APP } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { NO_CONSENT } from '@utils/consent';
import { WxCampaignModel, WxLeadModel } from '../campaigns/wxCampaign.model';
import { websiteCampaignService } from '../campaigns/wxCampaign.service';
import type { CampaignInput } from '../campaigns/wxCampaign.content';
import type { OccasionInput } from '../occasions/wxOccasion.content';
import { WxOccasionModel } from '../occasions/wxOccasion.model';
import { websiteOccasionService } from '../occasions/wxOccasion.service';
import type { ComponentInput } from '../shared/wx.component';
import { WxIssues } from '../shared/wx.errors';
import { forgetLive } from '../shared/wx.live';
import { WxBatchModel, WxHealthModel, WxLogModel, WxSettingsModel, WxStatModel, WxVersionModel } from '../shared/wx.models';
import { forgetSettings } from '../shared/wx.public';
import type { WxActor, WxComponent } from '../shared/wx.types';

/** Campaigns and occasions as people make them, and the actors who work with them. */

const MODELS = [WxCampaignModel, WxOccasionModel, WxLeadModel, WxVersionModel, WxLogModel, WxSettingsModel, WxStatModel, WxBatchModel, WxHealthModel];

/** The unique indexes are there before a test rests on one. */
export const indexesReady = async (): Promise<void> => {
  await Promise.all(MODELS.map((model) => model.init()));
};

/** What this process remembers between tests. */
export const forgetAll = (): void => {
  forgetLive();
  forgetSettings();
};

export const gone = (): string => new Types.ObjectId().toHexString();
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const later = (ms: number): string => new Date(Date.now() + ms).toISOString();

export const actor: WxActor = { id: new Types.ObjectId().toHexString(), via: 'PORTAL' };
export const agent: WxActor = { id: actor.id, via: 'MCP' };

const CONTEXT = { req: {}, res: {}, device_id: null, noRedis: false, consent: NO_CONSENT, isClientGone: () => false };

/** Somebody signed in with these roles. */
export const as = (...roles: string[]): GraphQLContext => ({ ...CONTEXT, user: { id: actor.id, email: null, roles } }) as unknown as GraphQLContext;
export const nobody = { ...CONTEXT, user: null } as unknown as GraphQLContext;
export const viaMcp = (...roles: string[]): GraphQLContext => ({ ...as(...roles), client: { surface: 'API', app: MCP_CLIENT_APP } });
export const consenting = { ...nobody, consent: { analytics: true, marketing: false } } as GraphQLContext;

interface Refusal {
  code: string;
  message: string;
  issues?: { path: string; message: string }[];
  conflicts?: { severity: string }[];
  current_version?: number;
}

/** What a call was refused with; null when it was not. */
export async function refusal(run: () => unknown): Promise<Refusal | null> {
  try {
    await run();
    return null;
  } catch (error) {
    const { message, extensions } = error as { message: string; extensions?: Record<string, unknown> };
    return { message, ...extensions } as Refusal;
  }
}

/** The paths of what was wrong. */
export const pathsOf = (refused: Refusal | null): string[] => (refused?.issues ?? []).map((issue) => issue.path);

export const IMAGE = 'https://ik.imagekit.io/esdata1/banner.png';
export const VIDEO = 'https://ik.imagekit.io/esdata1/clip.mp4';

export const bar = (over: Partial<ComponentInput> = {}): ComponentInput => ({
  type: 'ANNOUNCEMENT_BAR',
  ...over,
  values: { heading: 'Pods this week', cta_label: 'See pods', cta_url: '/about', ...over.values },
});

export const popup = (over: Partial<ComponentInput> = {}): ComponentInput => ({
  type: 'PROMO_POPUP',
  ...over,
  values: { heading: 'New here?', cta_label: 'Join', cta_url: 'https://mweb.duncit.com', ...over.values },
});

export const leadForm = (over: Partial<ComponentInput> = {}): ComponentInput => ({
  type: 'LEAD_FORM',
  id: 'form-0001',
  placement: 'INLINE_SECONDARY',
  ...over,
  values: { heading: 'Host with us', lead_type: 'HOST_LEAD', form_fields: ['EMAIL', 'PHONE', 'CITY'], ...over.values },
});

export const landing = (slug: string, over: Partial<ComponentInput> = {}): ComponentInput => ({
  type: 'LANDING_PAGE',
  ...over,
  values: { page_slug: slug, page_seo_title: 'A page', page_seo_description: 'About it', heading: 'A page', body: 'Words.', cta_label: 'Go', cta_url: '/', ...over.values },
});

export const campaignInput = (over: CampaignInput = {}): CampaignInput => ({ name: 'Pods this week', sites: ['MAIN'], components: [bar()], ...over });

export const strip = (over: Partial<ComponentInput> = {}): ComponentInput => ({
  type: 'GREETING_STRIP',
  ...over,
  values: { heading: 'Happy Diwali', shapes: ['DIYA'], ...over.values },
});

export const occasionInput = (over: OccasionInput = {}): OccasionInput => ({
  name: 'Diwali 2027',
  occasion_type: 'DIWALI',
  sites: ['MAIN'],
  components: [strip()],
  starts_at: later(-HOUR),
  ends_at: later(3 * DAY),
  ...over,
});

export const draftCampaign = (over: CampaignInput = {}) => websiteCampaignService.create(campaignInput(over), null, null, actor);
export const draftOccasion = (over: OccasionInput = {}) => websiteOccasionService.create(occasionInput(over), null, null, actor);

/** A campaign on the websites, whatever else is there. */
export async function liveCampaign(over: CampaignInput = {}) {
  const draft = await draftCampaign(over);
  return websiteCampaignService.publish(String(draft._id), draft.version, true, actor);
}

export async function liveOccasion(over: OccasionInput = {}) {
  const draft = await draftOccasion(over);
  return websiteOccasionService.publish(String(draft._id), draft.version, true, actor);
}

/** A stored component, with everything it needs. */
export const component = (over: Partial<WxComponent> = {}): WxComponent => ({
  id: 'component-1',
  type: 'ANNOUNCEMENT_BAR',
  enabled: true,
  placement: 'TOP_BAR',
  values: {},
  site_overrides: [],
  pages: [],
  exclude_pages: [],
  devices: ['DESKTOP', 'TABLET', 'MOBILE'],
  trigger: 'IMMEDIATE',
  delay_seconds: 0,
  scroll_percent: 0,
  frequency: 'EVERY_VISIT',
  frequency_hours: 0,
  max_views: 0,
  dismissible: true,
  dismiss_hours: 24,
  suppress_after_conversion: false,
  ...over,
});

/** The paths of what is wrong, and of what is only needed to publish. */
export async function issuesOf(read: (issues: WxIssues) => unknown): Promise<{ wrong: string[]; needed: string[]; messages: string[] }> {
  const issues = new WxIssues();
  await read(issues);
  return { wrong: issues.wrong.map((one) => one.path), needed: issues.needed.map((one) => one.path), messages: issues.all.map((one) => one.message) };
}
