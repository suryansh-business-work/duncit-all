import { ttlCache } from '@utils/ttlCache';
import { bannerItemsAt } from '../banners/wxBanner.items';
import { precedence } from './wx.conflicts';
import { itemsOf, type Drawable } from './wx.items';
import { drawnAt, liveSet, nextChange, type LiveSet } from './wx.live';
import type { WxSettingsDoc } from './wx.models';
import { isOn, safeguardsOf, settingsDoc } from './wx.settings';
import { landingPath, normalizePath } from './wx.sites';
import type { WxConfig, WxItem, WxKind, WxSafeguards, WxSite } from './wx.types';

/** What the websites are sent: only what is published, on, and showing at this moment. */

const NO_SAFEGUARDS: WxSafeguards = { cooldown_seconds: 0, max_intrusive: 99 };

/** The winners first: the first item of a group a visitor can see is the one that shows. */
async function sortedItems(site: WxSite, path: string, drawn: readonly Drawable[]): Promise<WxItem[]> {
  const ordered = [...drawn].sort((a, b) => precedence({ ...a, start: a.window.starts_at.getTime() }, { ...b, start: b.window.starts_at.getTime() }));
  const lists = await Promise.all(ordered.map((record) => itemsOf(record, site, path)));
  return lists.flat();
}

/** One page's configuration out of what is given. A preview has no safeguards: everything asked for shows. */
export async function configOf(site: WxSite, path: string, drawn: readonly Drawable[], safeguards: WxSafeguards | null, now: Date, next: Date | null = null): Promise<WxConfig> {
  return {
    v: 1,
    site,
    path,
    server_time: now.toISOString(),
    next_change_at: next?.toISOString() ?? null,
    safeguards: safeguards ?? NO_SAFEGUARDS,
    items: await sortedItems(site, path, drawn),
  };
}

const SETTINGS_TTL_MS = 5_000;
const settingsCache = ttlCache<WxSettingsDoc>(SETTINGS_TTL_MS, 1);

/** The switches are read through the cache: at worst a few seconds old, and never a database read per visitor. */
const cachedSettings = (): Promise<WxSettingsDoc> => settingsCache.get('settings', settingsDoc);

export const forgetSettings = (): void => settingsCache.forget('settings');

export const withSwitches = (set: LiveSet, settings: WxSettingsDoc): LiveSet => ({
  campaigns: isOn(settings, 'CAMPAIGN') ? set.campaigns : [],
  occasions: isOn(settings, 'OCCASION') ? set.occasions : [],
  banners: set.banners,
});

/** What is published, with the emergency switches applied. */
export async function publishedNow(): Promise<{ set: LiveSet; settings: WxSettingsDoc }> {
  const settings = await cachedSettings();
  return { set: withSwitches(await liveSet(), settings), settings };
}

export async function publicConfig(site: WxSite, rawPath: string, now = new Date()): Promise<WxConfig> {
  const { set, settings } = await publishedNow();
  const config = await configOf(site, normalizePath(rawPath).slice(0, 200), drawnAt(set, now), safeguardsOf(settings), now, nextChange(set, site, now));
  // Website portal › Banners come after the campaigns and occasions: a strip stacks under a campaign's bar.
  return { ...config, items: [...config.items, ...(await bannerItemsAt(set.banners, site, config.path))] };
}

/** How long an answer may be kept: never past the moment it would change by itself. */
export const MAX_AGE_SECONDS = 20;

export function maxAge(config: WxConfig, now = new Date()): number {
  if (!config.next_change_at) return MAX_AGE_SECONDS;
  const left = Math.floor((Date.parse(config.next_change_at) - now.getTime()) / 1000);
  return Math.max(0, Math.min(MAX_AGE_SECONDS, left));
}

export interface Landing {
  title: string;
  description: string;
  image: string;
}

const words = (value: unknown): string => (typeof value === 'string' ? value : '');

/** A landing page's card, while its record shows; null is a page that does not exist. */
export async function publicLanding(site: WxSite, kind: WxKind, slug: string): Promise<Landing | null> {
  const config = await publicConfig(site, landingPath(kind, slug));
  const item = config.items.find((one) => one.placement === 'PAGE' && one.kind === kind);
  if (!item) return null;
  const { page_seo_title, page_seo_description, image_desktop } = item.values;
  return { title: words(page_seo_title), description: words(page_seo_description), image: words(image_desktop) };
}
