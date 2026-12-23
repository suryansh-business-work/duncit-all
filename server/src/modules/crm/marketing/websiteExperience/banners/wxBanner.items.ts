import { SITE_SOURCE } from '../shared/wx.items';
import { tagged } from '../shared/wx.links';
import { showsOnPath } from '../shared/wx.sites';
import { WX_DEVICES, type WxItem, type WxSite, type WxValues } from '../shared/wx.types';
import type { WxBannerDoc } from './wxBanner.model';
import { BANNER_DISMISS_HOURS, BANNER_PLACEMENT, BANNER_TYPE, STRIP_PLACEMENT } from './wxBanner.types';

/** An enabled banner as read for the websites. */
export type LiveBanner = WxBannerDoc;

/** Whether a banner shows on a path of a website: a strip on every page, a page banner on its own. */
export const showsAt = (banner: LiveBanner, site: WxSite, path: string): boolean =>
  banner.sites.includes(site) && (banner.kind === 'STRIP' || showsOnPath(path, banner.pages, []));

/** Higher priority first; among equals the older one, so a new banner never jumps ahead of a running one. */
export const byPriority = (a: LiveBanner, b: LiveBanner): number =>
  b.priority - a.priority || a.created_at.getTime() - b.created_at.getTime() || String(a._id).localeCompare(String(b._id));

/** The banner's own link carries its tracking id, so its visits can be told apart in Google Analytics too. */
async function linkOf(banner: LiveBanner, site: WxSite): Promise<string> {
  if (!banner.link_url) return '';
  return tagged(banner.link_url, { source: SITE_SOURCE[site], medium: 'website_banner', campaign: banner.track_id.toLowerCase(), content: BANNER_TYPE[banner.kind].toLowerCase() });
}

function valuesOf(banner: LiveBanner, link: string): WxValues {
  const shared = { track_id: banner.track_id, theme: banner.theme, link_url: link, link_label: banner.link_label };
  if (banner.kind === 'STRIP') {
    const { text, icon, terms_url, terms_label, animation, marquee_speed, marquee_direction } = banner;
    return { ...shared, text, icon, terms_url, terms_label, animation, marquee_speed, marquee_direction };
  }
  const { style, heading, body, image_desktop, image_mobile, image_alt } = banner;
  return { ...shared, style, heading, body, image_desktop, image_mobile, image_alt };
}

/** One banner as a website is sent it: a plain component that competes with nothing, so strips stack. */
export async function bannerItem(banner: LiveBanner, site: WxSite): Promise<WxItem> {
  return {
    kind: 'BANNER',
    entity_id: String(banner._id),
    component_id: banner.track_id,
    type: BANNER_TYPE[banner.kind],
    placement: banner.kind === 'STRIP' ? STRIP_PLACEMENT : BANNER_PLACEMENT[banner.position],
    layer: 'FLOW',
    group: null,
    intrusive: false,
    priority: banner.priority,
    values: valuesOf(banner, await linkOf(banner, site)),
    variants: [],
    devices: [...WX_DEVICES],
    trigger: 'IMMEDIATE',
    delay_seconds: 0,
    scroll_percent: 0,
    frequency: 'EVERY_VISIT',
    frequency_hours: 0,
    max_views: 0,
    dismissible: banner.dismissible,
    dismiss_hours: BANNER_DISMISS_HOURS,
    suppress_after_conversion: false,
    goal: null,
    starts_at: null,
    ends_at: null,
  };
}

/** What the enabled banners put on one page of a website, in the order they show. */
export function bannerItemsAt(banners: readonly LiveBanner[], site: WxSite, path: string): Promise<WxItem[]> {
  const here = banners.filter((banner) => showsAt(banner, site, path)).sort(byPriority);
  return Promise.all(here.map((banner) => bannerItem(banner, site)));
}
