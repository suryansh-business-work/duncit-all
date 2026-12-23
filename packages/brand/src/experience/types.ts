/**
 * What the server sends about one page of a website, as `GET /wx/config` and
 * `POST /wx/preview` answer it. The server's own types
 * (server/src/modules/crm/marketing/websiteExperience/shared/wx.types.ts) are
 * the source of truth; a name this build does not know is skipped, never
 * thrown on.
 */

export type WxSite = 'MAIN' | 'EARNWITH' | 'ADS' | 'PARTNERS';
/** BANNER is Website portal › Banners: top strips and page banners. */
export type WxKind = 'CAMPAIGN' | 'OCCASION' | 'BANNER';

export type WxPlacement =
  | 'TOP_BAR'
  | 'HEADER'
  | 'HERO'
  | 'INLINE_PRIMARY'
  | 'INLINE_SECONDARY'
  | 'FOOTER'
  | 'FLOATING'
  | 'POPUP'
  | 'OVERLAY'
  | 'STICKY_BOTTOM'
  | 'PAGE'
  | 'PAGE_TOP'
  | 'PAGE_MIDDLE'
  | 'PAGE_BOTTOM';

export type WxDevice = 'DESKTOP' | 'TABLET' | 'MOBILE';
export type WxTrigger = 'IMMEDIATE' | 'DELAY' | 'SCROLL' | 'EXIT_INTENT';
export type WxFrequency = 'EVERY_VISIT' | 'ONCE_PER_SESSION' | 'ONCE_PER_PERIOD';
export type WxLayer = 'FLOW' | 'FLOATING' | 'BLOCKING' | 'DECORATION' | 'THEME' | 'PAGE';
export type WxGoal = 'LEAD' | 'CTA_CLICK';

/** One block of a landing page. */
export interface WxSection {
  heading: string;
  body: string;
  image_url: string;
}

export type WxValue = string | number | boolean | readonly string[] | readonly WxSection[] | null;
export type WxValues = Readonly<Record<string, WxValue | undefined>>;

/** Where a component goes and what it competes with. */
interface WxWhere {
  placement: WxPlacement;
  layer: WxLayer;
  devices: readonly WxDevice[];
  /** Only one component of a group shows at a time; null shows beside anything. */
  group: string | null;
  priority: number;
  /** Interrupts the visitor: counted against the site's safeguards. */
  intrusive: boolean;
}

/** When it appears and for how long. */
interface WxWhen {
  starts_at: string | null;
  ends_at: string | null;
  trigger: WxTrigger;
  delay_seconds: number;
  scroll_percent: number;
}

/** How often one visitor sees it, and what keeps it away from them. */
interface WxHowOften {
  frequency: WxFrequency;
  frequency_hours: number;
  max_views: number;
  dismissible: boolean;
  dismiss_hours: number;
  goal: WxGoal | null;
  suppress_after_conversion: boolean;
}

/** One component of a campaign or an occasion: everything needed to draw it. */
export interface WxItem extends WxWhere, WxWhen, WxHowOften {
  kind: WxKind;
  entity_id: string;
  component_id: string;
  type: string;
  values: WxValues;
  /** Empty unless an A/B test runs; each entry then holds the full values of that variant. */
  variants: readonly { key: string; weight: number; values: WxValues }[];
}

export interface WxSafeguards {
  cooldown_seconds: number;
  max_intrusive: number;
}

export interface WxConfig {
  v: 1;
  site: WxSite;
  path: string;
  server_time: string;
  /** When this answer may change by itself: the next start or end. */
  next_change_at: string | null;
  safeguards: WxSafeguards;
  /** Sorted by precedence: the first of a group a visitor can see wins. */
  items: readonly WxItem[];
}

export interface WxPreviewConfig extends WxConfig {
  preview: true;
  /** The only origin the preview talks to. */
  portal_origin: string;
  expires_at: string;
}

/** Why a component of the configuration is not drawn. */
export type WxHiddenReason = 'DEVICE' | 'NO_SLOT' | 'GROUP' | 'DISMISSED' | 'WAITING_TRIGGER' | 'COOLDOWN' | 'ENDED' | 'ERROR';

export type WxEventType = 'ELIGIBLE' | 'IMPRESSION' | 'CLICK' | 'CTA_CLICK' | 'DISMISS' | 'INTERACTION' | 'RENDER_ERROR';

/** Undoes something: a listener, a timer, a node, a style. Safe to call twice. */
export type Disposer = () => void;
