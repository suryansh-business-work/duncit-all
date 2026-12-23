import { ttlCache } from '@utils/ttlCache';
import { WxCampaignModel } from '../campaigns/wxCampaign.model';
import { WxBannerModel } from '../banners/wxBanner.model';
import type { LiveBanner } from '../banners/wxBanner.items';
import { WxOccasionModel } from '../occasions/wxOccasion.model';
import type { Claim } from './wx.conflicts';
import type { Drawable } from './wx.items';
import type { WxRecord } from './wx.models';
import { nextEdge, openWindow, type LiveWindow } from './wx.schedule';
import type { CampaignContent, OccasionContent, WxKind, WxSite } from './wx.types';

/**
 * Everything published, read once and kept for a few seconds, so a busy
 * website costs the database one read. A save in this process forgets it at
 * once; another process catches up within the time to live.
 */

const LIVE_TTL_MS = 5_000;

/** A published record: it has a live copy. */
export type LiveRecord<C> = WxRecord<C> & { live: C };

export interface LiveSet {
  campaigns: LiveRecord<CampaignContent>[];
  occasions: LiveRecord<OccasionContent>[];
  /** Website portal › Banners that are switched on. They have no schedule. */
  banners: LiveBanner[];
}

const cache = ttlCache<LiveSet>(LIVE_TTL_MS, 1);
const CACHE_KEY = 'live';

async function load(): Promise<LiveSet> {
  const published = { state: 'LIVE', live: { $ne: null } };
  const [campaigns, occasions, banners] = await Promise.all([
    WxCampaignModel.find(published).lean<LiveRecord<CampaignContent>[]>(),
    WxOccasionModel.find({ ...published, enabled: { $ne: false } }).lean<LiveRecord<OccasionContent>[]>(),
    WxBannerModel.find({ enabled: true }).lean<LiveBanner[]>(),
  ]);
  return { campaigns, occasions, banners };
}

export const liveSet = (): Promise<LiveSet> => cache.get(CACHE_KEY, load);
export const forgetLive = (): void => cache.forget(CACHE_KEY);

/** A copy of a campaign's content, ready to be drawn. */
export function drawCampaign(id: string, content: CampaignContent, window: LiveWindow): Drawable {
  return {
    kind: 'CAMPAIGN',
    entity_id: id,
    sites: content.sites,
    components: content.components,
    pages: [],
    exclude_pages: [],
    priority: content.priority,
    window,
    variants: content.variants,
    winner_variant: content.winner_variant,
    utm_campaign: content.utm_campaign,
    goal: content.goal,
  };
}

/** A copy of an occasion's content, ready to be drawn. */
export function drawOccasion(id: string, content: OccasionContent, window: LiveWindow): Drawable {
  return {
    kind: 'OCCASION',
    entity_id: id,
    sites: content.sites,
    components: content.components,
    pages: content.pages,
    exclude_pages: content.exclude_pages,
    priority: content.priority,
    window,
    variants: [],
    winner_variant: null,
    utm_campaign: '',
    goal: null,
  };
}

/** What is showing at a moment. */
export function drawnAt(set: LiveSet, now: Date): Drawable[] {
  const drawn: Drawable[] = [];
  for (const record of set.campaigns) {
    const window = openWindow(record.live_windows, now);
    if (window) drawn.push(drawCampaign(String(record._id), record.live, window));
  }
  for (const record of set.occasions) {
    const window = openWindow(record.live_windows, now);
    if (window) drawn.push(drawOccasion(String(record._id), record.live, window));
  }
  return drawn;
}

/** The next moment a website's answer may change by itself. */
export function nextChange(set: LiveSet, site: WxSite, now: Date): Date | null {
  const records = [...set.campaigns, ...set.occasions].filter((record) => record.live.sites.includes(site));
  return nextEdge(records.flatMap((record) => record.live_windows), now);
}

/** The windows that are open or still to come. */
export const stillAhead = (windows: readonly LiveWindow[], now: Date): LiveWindow[] => windows.filter((window) => !window.ends_at || window.ends_at > now);

interface Claimable {
  name: string;
  sites: WxSite[];
  priority: number;
  components: Claim['components'];
  pages?: string[];
}

/** A record's claim on the websites: what it shows, and from now on when. */
export function claimOf(kind: WxKind, id: string, content: Claimable, windows: readonly LiveWindow[], now: Date): Claim {
  return {
    kind,
    entity_id: id,
    name: content.name,
    sites: content.sites,
    priority: content.priority,
    windows: stillAhead(windows, now),
    components: content.components,
    pages: content.pages ?? [],
  };
}

/** Everything showing or still to show. */
export function liveClaims(set: LiveSet, now: Date): Claim[] {
  const of = (kind: WxKind, records: readonly LiveRecord<CampaignContent | OccasionContent>[]): Claim[] =>
    records.filter((record) => stillAhead(record.live_windows, now).length > 0).map((record) => claimOf(kind, String(record._id), record.live, record.live_windows, now));
  return [...of('CAMPAIGN', set.campaigns), ...of('OCCASION', set.occasions)];
}
