import { GraphQLError } from 'graphql';
import { getUrlConfigs } from '@config/url-configs';
import { trimTrailingSlash } from '@utils/url';
import { signedLink } from '@utils/signed-link';
import { BLANK_CAMPAIGN, readCampaign, type CampaignInput } from '../campaigns/wxCampaign.content';
import { CAMPAIGNS } from '../campaigns/wxCampaign.service';
import { BLANK_OCCASION, readOccasion, type OccasionInput } from '../occasions/wxOccasion.content';
import { OCCASIONS } from '../occasions/wxOccasion.service';
import { badInput, WxIssues } from './wx.errors';
import type { Drawable } from './wx.items';
import { drawCampaign, drawOccasion, drawnAt } from './wx.live';
import { configOf, publishedNow } from './wx.public';
import { findRecord } from './wx.records';
import { isSite, normalizePath, siteDef, siteUrls } from './wx.sites';
import type { WxConfig, WxSite } from './wx.types';

/**
 * Showing what is not published, on the real website, to the person asking. A
 * preview link is signed, names exactly what it shows on which website, and
 * stops working by itself. Nothing is stored and no visitor sees anything.
 */

const PREVIEW_MS = 20 * 60 * 1000;
const link = signedLink('website-experience-preview', PREVIEW_MS);

/** The name of the query parameter the websites look for. */
export const PREVIEW_PARAM = 'wx_preview';

interface Scope {
  site: WxSite;
  campaigns: string[];
  occasions: string[];
  active: boolean;
}

const MAX_RECORDS = 10;

export interface PreviewInput {
  site: WxSite;
  path?: string | null;
  campaign_ids?: string[] | null;
  occasion_ids?: string[] | null;
  include_active?: boolean | null;
}

export interface DraftInput extends PreviewInput {
  campaign?: CampaignInput | null;
  campaign_id?: string | null;
  occasion?: OccasionInput | null;
  occasion_id?: string | null;
}

const listOf = (ids: string[] | null | undefined, at: string): string[] => {
  const list = [...new Set(ids ?? [])];
  if (list.length > MAX_RECORDS) throw badInput(at, `At most ${MAX_RECORDS} at once.`);
  return list;
};

/** A path worth opening: a pattern stands for many pages, so it opens the home page instead. */
function pathOf(raw: string | null | undefined): string {
  const path = normalizePath(raw ?? '/');
  return path.includes('*') || path.length > 200 ? '/' : path;
}

/** Always showing, whatever its dates: this is a look at the work, not at the calendar. */
const always = (now: Date) => ({ starts_at: now, ends_at: null });

async function savedDrafts(campaigns: readonly string[], occasions: readonly string[], now: Date): Promise<Drawable[]> {
  const [ours, theirs] = await Promise.all([Promise.all(campaigns.map((id) => findRecord(CAMPAIGNS, id))), Promise.all(occasions.map((id) => findRecord(OCCASIONS, id)))]);
  return [
    ...ours.map((record) => drawCampaign(String(record._id), record.content, always(now))),
    ...theirs.map((record) => drawOccasion(String(record._id), record.content, always(now))),
  ];
}

/** What is live there too, without the records whose drafts are being shown. */
async function alsoActive(shown: readonly Drawable[], wanted: boolean, now: Date): Promise<Drawable[]> {
  if (!wanted) return [];
  const replaced = new Set(shown.map((one) => `${one.kind}:${one.entity_id}`));
  return drawnAt((await publishedNow()).set, now).filter((one) => !replaced.has(`${one.kind}:${one.entity_id}`));
}

async function scopeConfig(scope: Scope, path: string, extra: readonly Drawable[] = []): Promise<WxConfig> {
  const now = new Date();
  const drafts = [...extra, ...(await savedDrafts(scope.campaigns, scope.occasions, now))];
  return configOf(scope.site, path, [...drafts, ...(await alsoActive(drafts, scope.active, now))], null, now);
}

/** Where the console lives: the only page a preview answers to. */
export async function consoleOrigin(): Promise<string> {
  return trimTrailingSlash((await getUrlConfigs()).marketingUrl);
}

export async function previewLink(input: PreviewInput) {
  const scope: Scope = {
    site: input.site,
    campaigns: listOf(input.campaign_ids, 'campaign_ids'),
    occasions: listOf(input.occasion_ids, 'occasion_ids'),
    active: input.include_active ?? true,
  };
  const path = pathOf(input.path);
  const config = await scopeConfig(scope, path);
  const token = link.sign(JSON.stringify(scope));
  const origin = (await siteUrls())[input.site];
  const url = new URL(`${origin}${path}`);
  url.searchParams.set(PREVIEW_PARAM, token);
  return {
    url: url.toString(),
    token,
    site: input.site,
    path,
    origin: new URL(origin).origin,
    expires_at: new Date(Date.now() + PREVIEW_MS).toISOString(),
    config_json: JSON.stringify(config),
  };
}

function readScope(token: string): Scope {
  const body = link.verify(token);
  const scope = body ? (JSON.parse(body) as Scope) : null;
  if (!scope || !isSite(scope.site)) throw new GraphQLError('This preview has expired.', { extensions: { code: 'UNAUTHENTICATED' } });
  return scope;
}

/** What the website draws for a preview link. */
export async function openPreview(token: string, path: string) {
  const scope = readScope(token);
  const config = await scopeConfig(scope, pathOf(path));
  return { ...config, preview: true, portal_origin: new URL(await consoleOrigin()).origin, expires_at: expiryOf(token) };
}

/** The expiry is inside the signed part; it was verified before this is read. */
function expiryOf(token: string): string {
  const { e } = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString()) as { e: number };
  return new Date(e).toISOString();
}

async function unsavedCampaign(input: DraftInput, now: Date): Promise<Drawable[]> {
  if (!input.campaign) return [];
  const current = input.campaign_id ? (await findRecord(CAMPAIGNS, input.campaign_id)).content : { ...BLANK_CAMPAIGN, sites: [input.site] };
  // Half-typed work is drawn as far as it goes; saving is where mistakes are refused.
  const content = await readCampaign(input.campaign, current, new WxIssues());
  return [drawCampaign(input.campaign_id ?? 'draft', content, always(now))];
}

async function unsavedOccasion(input: DraftInput, now: Date): Promise<Drawable[]> {
  if (!input.occasion) return [];
  const current = input.occasion_id ? (await findRecord(OCCASIONS, input.occasion_id)).content : { ...BLANK_OCCASION, sites: [input.site] };
  const content = await readOccasion(input.occasion, current, new WxIssues());
  return [drawOccasion(input.occasion_id ?? 'draft', content, always(now))];
}

/** The configuration of unsaved work, for the console's preview frame. */
export async function draftConfig(input: DraftInput): Promise<string> {
  const now = new Date();
  const unsaved = [...(await unsavedCampaign(input, now)), ...(await unsavedOccasion(input, now))];
  const campaigns = listOf(input.campaign_ids, 'campaign_ids').filter((id) => id !== input.campaign_id);
  const occasions = listOf(input.occasion_ids, 'occasion_ids').filter((id) => id !== input.occasion_id);
  const scope: Scope = { site: siteDef(input.site).site, campaigns, occasions, active: input.include_active ?? false };
  return JSON.stringify(await scopeConfig(scope, pathOf(input.path), unsaved));
}
