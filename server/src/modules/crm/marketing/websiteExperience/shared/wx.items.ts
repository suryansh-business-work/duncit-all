import { tagged, type WxUtm } from './wx.links';
import { componentDef, groupOf, isIntrusive, layerOf, textOf } from './wx.registry';
import { showsOnPath, slotExists } from './wx.sites';
import type { LiveWindow } from './wx.schedule';
import type { WxComponent, WxGoal, WxItem, WxKind, WxSite, WxValues, WxVariant } from './wx.types';

/** A record as it is drawn: one copy of its content in one window. */
export interface Drawable {
  kind: WxKind;
  entity_id: string;
  sites: readonly WxSite[];
  components: readonly WxComponent[];
  pages: readonly string[];
  exclude_pages: readonly string[];
  priority: number;
  window: LiveWindow;
  variants: readonly WxVariant[];
  winner_variant: string | null;
  utm_campaign: string;
  goal: WxGoal | null;
}

const LINKS = ['cta_url', 'secondary_cta_url'] as const;

/** The utm_source of each website, for every tagged link it shows. */
export const SITE_SOURCE: Readonly<Record<WxSite, string>> = { MAIN: 'duncit_website', EARNWITH: 'earnwith_website', ADS: 'ads_website', PARTNERS: 'partners_website' };

/** The values with the campaign's tags on every button that leads to a Duncit page. */
async function withUtm(values: WxValues, utm: WxUtm): Promise<WxValues> {
  const links = LINKS.flatMap((key) => {
    const link = values[key];
    return typeof link === 'string' ? [{ key, link }] : [];
  });
  const withTags = await Promise.all(links.map(async ({ key, link }) => [key, await tagged(link, utm)] as const));
  return { ...values, ...Object.fromEntries(withTags) };
}

const overrideFor = (component: WxComponent, site: WxSite): WxValues => component.site_overrides.find((one) => one.site === site)?.values ?? {};

const variantValues = (variant: WxVariant | undefined, componentId: string): WxValues => variant?.overrides.find((one) => one.component_id === componentId)?.values ?? {};

function utmOf(record: Drawable, component: WxComponent, site: WxSite, variant: string): WxUtm {
  const content = [component.type.toLowerCase(), variant.toLowerCase()].filter(Boolean).join('-');
  return { source: SITE_SOURCE[site], medium: record.kind === 'CAMPAIGN' ? 'website_campaign' : 'website_occasion', campaign: record.utm_campaign, content };
}

/** While a test runs each variant is sent with its own values; a picked winner is simply what the component says. */
function variantsFor(record: Drawable, component: WxComponent, site: WxSite, base: WxValues): Promise<WxItem['variants']> {
  const running = record.winner_variant || record.variants.length < 2 ? [] : record.variants;
  return Promise.all(
    running.map(async ({ key, weight, overrides }) => {
      const own = overrides.find((one) => one.component_id === component.id)?.values ?? {};
      return { key, weight, values: await withUtm({ ...base, ...own }, utmOf(record, component, site, key)) };
    })
  );
}

/** One component as a website is sent it. */
export async function itemOf(record: Drawable, component: WxComponent, site: WxSite): Promise<WxItem> {
  const def = componentDef(component.type);
  const winner = record.variants.find((variant) => variant.key === record.winner_variant);
  const base = { ...component.values, ...variantValues(winner, component.id), ...overrideFor(component, site) };
  const values = await withUtm(base, utmOf(record, component, site, winner?.key ?? ''));
  return {
    kind: record.kind,
    entity_id: record.entity_id,
    component_id: component.id,
    type: component.type,
    placement: component.placement,
    layer: layerOf(def, component.placement),
    group: groupOf(def, component.placement, base),
    intrusive: isIntrusive(def, component.placement),
    priority: record.priority,
    values,
    variants: await variantsFor(record, component, site, base),
    devices: component.devices,
    trigger: component.trigger,
    delay_seconds: component.delay_seconds,
    scroll_percent: component.scroll_percent,
    frequency: component.frequency,
    frequency_hours: component.frequency_hours,
    max_views: component.max_views,
    dismissible: component.dismissible,
    dismiss_hours: component.dismiss_hours,
    suppress_after_conversion: component.suppress_after_conversion,
    goal: record.goal,
    starts_at: record.window.starts_at.toISOString(),
    ends_at: record.window.ends_at?.toISOString() ?? null,
  };
}

/** Whether a landing component's own page is the path being asked for. */
function isLandingOn(component: WxComponent, kind: WxKind, path: string): boolean {
  return path === `/${kind === 'CAMPAIGN' ? 'campaign' : 'occasion'}/${textOf(component.values.page_slug)}`;
}

function showsHere(record: Drawable, component: WxComponent, site: WxSite, path: string): boolean {
  if (!component.enabled || !slotExists(site, component.placement, path)) return false;
  if (component.placement === 'PAGE') return isLandingOn(component, record.kind, path);
  return showsOnPath(path, record.pages, record.exclude_pages) && showsOnPath(path, component.pages, component.exclude_pages);
}

/** What one record puts on a path of a website. */
export function itemsOf(record: Drawable, site: WxSite, path: string): Promise<WxItem[]> {
  const here = record.sites.includes(site) ? record.components.filter((component) => showsHere(record, component, site, path)) : [];
  return Promise.all(here.map((component) => itemOf(record, component, site)));
}
