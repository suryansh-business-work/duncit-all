/**
 * Website Campaigns and Website Occasions: the words both systems share.
 *
 * They are two separate products with their own records, lifecycles and
 * analytics; what they share is where something can go on a website
 * (placements), when it may show (schedules, devices, triggers, frequency) and
 * the one public configuration the websites read.
 */

/** Every Duncit website these systems reach. The same four `WebsiteNavSite` names. */
export const WX_SITES = ['MAIN', 'EARNWITH', 'ADS', 'PARTNERS'] as const;
export type WxSite = (typeof WX_SITES)[number];

export const WX_KINDS = ['CAMPAIGN', 'OCCASION'] as const;
export type WxKind = (typeof WX_KINDS)[number];

/** Who the websites' figures are about: the two systems, and Website portal › Banners. */
export const WX_STAT_KINDS = [...WX_KINDS, 'BANNER'] as const;
export type WxStatKind = (typeof WX_STAT_KINDS)[number];

export const WX_PLACEMENTS = [
  'TOP_BAR',
  'HEADER',
  'HERO',
  'INLINE_PRIMARY',
  'INLINE_SECONDARY',
  'FOOTER',
  'FLOATING',
  'POPUP',
  'OVERLAY',
  'STICKY_BOTTOM',
  'PAGE',
  // Website portal › Banners: below the header, between the sections, above the footer of any page.
  'PAGE_TOP',
  'PAGE_MIDDLE',
  'PAGE_BOTTOM',
] as const;
export type WxPlacement = (typeof WX_PLACEMENTS)[number];

export const WX_DEVICES = ['DESKTOP', 'TABLET', 'MOBILE'] as const;
export type WxDevice = (typeof WX_DEVICES)[number];

export const WX_TRIGGERS = ['IMMEDIATE', 'DELAY', 'SCROLL', 'EXIT_INTENT'] as const;
export type WxTrigger = (typeof WX_TRIGGERS)[number];

export const WX_FREQUENCIES = ['EVERY_VISIT', 'ONCE_PER_SESSION', 'ONCE_PER_PERIOD'] as const;
export type WxFrequency = (typeof WX_FREQUENCIES)[number];

/** Worked out when read, never stored: a schedule moves a record through these by itself. */
export const WX_STATUSES = ['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'EXPIRED', 'ARCHIVED'] as const;
export type WxStatus = (typeof WX_STATUSES)[number];

/** What a person decided; the status is this and the clock. */
export const WX_STATES = ['DRAFT', 'LIVE', 'PAUSED', 'ARCHIVED'] as const;
export type WxState = (typeof WX_STATES)[number];

/**
 * How a component takes space. FLOW sits in the page, FLOATING over a corner
 * of it, BLOCKING over all of it (one at a time), DECORATION behind or around
 * it without ever taking a click, THEME changes colours or the logo, PAGE is a
 * page of its own.
 */
export const WX_LAYERS = ['FLOW', 'FLOATING', 'BLOCKING', 'DECORATION', 'THEME', 'PAGE'] as const;
export type WxLayer = (typeof WX_LAYERS)[number];

export const CAMPAIGN_COMPONENTS = [
  'ANNOUNCEMENT_BAR',
  'HERO_BANNER',
  'PROMO_POPUP',
  'EXIT_INTENT_POPUP',
  'FLOATING_CTA',
  'INLINE_BANNER',
  'COUNTDOWN_BANNER',
  'STICKY_BOTTOM_BAR',
  'LEAD_FORM',
  'SLIDE_IN_CARD',
  'VIDEO_BANNER',
  'TAKEOVER',
  'LANDING_PAGE',
] as const;
export type CampaignComponentType = (typeof CAMPAIGN_COMPONENTS)[number];

export const OCCASION_COMPONENTS = [
  'GREETING_STRIP',
  'FESTIVE_BAR',
  'HEADER_GARLAND',
  'HEADER_ARTWORK',
  'BACKGROUND',
  'FOOTER_DECORATION',
  'CORNER_DECORATION',
  'CONFETTI',
  'FLOATING_ELEMENTS',
  'FESTIVE_ICONS',
  'SEASONAL_ILLUSTRATION',
  'THEME_OVERRIDE',
  'ACCENT_COLORS',
  'LOGO_VARIANT',
  'HERO_ARTWORK',
  'GREETING_TEXT',
  'SEASONAL_BANNER',
  'OCCASION_BADGE',
  'GREETING_POPUP',
  'CELEBRATION_CARD',
  'OCCASION_COUNTDOWN',
  'OCCASION_CTA',
  'CELEBRATION_PAGE',
] as const;
export type OccasionComponentType = (typeof OCCASION_COMPONENTS)[number];

/** Website portal › Banners, drawn by the same renderer. */
export const BANNER_COMPONENTS = ['OFFER_STRIP', 'PAGE_BANNER'] as const;
export type BannerComponentType = (typeof BANNER_COMPONENTS)[number];

export type WxComponentType = CampaignComponentType | OccasionComponentType;

export const WX_FIELD_TYPES = [
  'TEXT',
  'LONG_TEXT',
  'LINK',
  'IMAGE',
  'VIDEO',
  'COLOR',
  'COLORS',
  'NUMBER',
  'BOOLEAN',
  'DATETIME',
  'ENUM',
  'ENUM_LIST',
  'SLUG',
  'SECTIONS',
] as const;
export type WxFieldType = (typeof WX_FIELD_TYPES)[number];

export const WX_FIELD_GROUPS = ['CONTENT', 'ACTION', 'MEDIA', 'APPEARANCE', 'COUNTDOWN', 'FORM', 'EFFECT', 'PAGE'] as const;
export type WxFieldGroup = (typeof WX_FIELD_GROUPS)[number];

/** One block of a landing page. */
export interface WxSection {
  heading: string;
  body: string;
  image_url: string;
}

export type WxValue = string | number | boolean | string[] | WxSection[] | null;
export type WxValues = Record<string, WxValue>;

/** One value a component takes: what it is, what it may hold and when it is asked for. */
export interface WxFieldDef {
  key: string;
  type: WxFieldType;
  group: WxFieldGroup;
  required?: boolean;
  max_length?: number;
  min?: number;
  max?: number;
  options?: readonly string[];
  /** Asked for only while another value of the same component is one of these. */
  depends_on?: { field: string; values: readonly string[] };
  default?: WxValue;
  /** Plain-English meaning, read by AI agents; the console shows its own words for the key. */
  help: string;
}

export type WxComponentCategory = 'PROMOTION' | 'DECORATIVE' | 'BRANDING' | 'INTERACTIVE';

/** A component: where it may go, how it behaves and which values it takes. The one place this is written. */
export interface WxComponentDef {
  type: WxComponentType;
  kind: WxKind;
  category: WxComponentCategory;
  layer: WxLayer;
  placements: readonly WxPlacement[];
  /** Only one component of a group shows at a time; null shows beside anything. */
  group: string | null;
  /** Interrupts the visitor: counted against the site's cooldown and session limit. */
  intrusive: boolean;
  dismissible: boolean;
  triggers: readonly WxTrigger[];
  devices: readonly WxDevice[];
  fields: readonly WxFieldDef[];
  help: string;
}

export interface WxSiteOverride {
  site: WxSite;
  values: WxValues;
}

/** One component of a campaign or an occasion, as stored. */
export interface WxComponent {
  id: string;
  type: WxComponentType;
  enabled: boolean;
  placement: WxPlacement;
  values: WxValues;
  site_overrides: WxSiteOverride[];
  /** Route patterns: an exact path, or `/blog/*` for everything under it. Empty shows on every page. */
  pages: string[];
  exclude_pages: string[];
  devices: WxDevice[];
  trigger: WxTrigger;
  delay_seconds: number;
  scroll_percent: number;
  frequency: WxFrequency;
  frequency_hours: number;
  /** Most times one visitor sees it in all; 0 for no limit. */
  max_views: number;
  dismissible: boolean;
  dismiss_hours: number;
  suppress_after_conversion: boolean;
}

/** One variant of a campaign: the values that differ, per component. */
export interface WxVariant {
  key: string;
  name: string;
  weight: number;
  overrides: { component_id: string; values: WxValues }[];
}

export const WX_OBJECTIVES = [
  'APP_DOWNLOADS',
  'POD_BOOKINGS',
  'REFERRALS',
  'USER_ACQUISITION',
  'CITY_LAUNCH',
  'OFFER',
  'FEATURE_ANNOUNCEMENT',
  'HOST_ONBOARDING',
  'CREATOR_ACQUISITION',
  'COMMUNITY_ONBOARDING',
  'ADVERTISER_ACQUISITION',
  'BRAND_PARTNERSHIP',
  'VENUE_ONBOARDING',
  'SUBSCRIPTION_OFFER',
  'DEMO_BOOKING',
  'LEAD_GENERATION',
  'OTHER',
] as const;
export type WxObjective = (typeof WX_OBJECTIVES)[number];

export const WX_GOALS = ['LEAD', 'CTA_CLICK'] as const;
export type WxGoal = (typeof WX_GOALS)[number];

/** What a campaign is, apart from its lifecycle. The working copy and the live copy have the same shape. */
export interface CampaignContent {
  name: string;
  description: string;
  objective: WxObjective;
  sites: WxSite[];
  components: WxComponent[];
  variants: WxVariant[];
  winner_variant: string | null;
  starts_at: Date | null;
  ends_at: Date | null;
  timezone: string;
  priority: number;
  utm_campaign: string;
  goal: WxGoal;
}

export const WX_RECURRENCES = ['NONE', 'ANNUAL', 'CUSTOM'] as const;
export type WxRecurrence = (typeof WX_RECURRENCES)[number];

export interface WxWindow {
  starts_at: Date;
  ends_at: Date;
}

export interface OccasionContent {
  name: string;
  occasion_type: string;
  description: string;
  sites: WxSite[];
  components: WxComponent[];
  pages: string[];
  exclude_pages: string[];
  starts_at: Date | null;
  ends_at: Date | null;
  timezone: string;
  recurrence: WxRecurrence;
  /** CUSTOM only: the dates of each coming year, one window each. */
  windows: WxWindow[];
  priority: number;
}

/** Who is acting, and through what. */
export interface WxActor {
  id: string;
  via: 'PORTAL' | 'MCP';
}

/** What a website is sent about one component: everything it needs to draw it and nothing else. */
export interface WxItem {
  kind: WxStatKind;
  entity_id: string;
  component_id: string;
  type: WxComponentType | BannerComponentType;
  placement: WxPlacement;
  layer: WxLayer;
  group: string | null;
  intrusive: boolean;
  priority: number;
  values: WxValues;
  variants: { key: string; weight: number; values: WxValues }[];
  devices: WxDevice[];
  trigger: WxTrigger;
  delay_seconds: number;
  scroll_percent: number;
  frequency: WxFrequency;
  frequency_hours: number;
  max_views: number;
  dismissible: boolean;
  dismiss_hours: number;
  suppress_after_conversion: boolean;
  goal: WxGoal | null;
  starts_at: string | null;
  ends_at: string | null;
}

export interface WxSafeguards {
  cooldown_seconds: number;
  max_intrusive: number;
}

/** What `GET /wx/config` answers: one page of one website, at this moment. */
export interface WxConfig {
  v: 1;
  site: WxSite;
  path: string;
  server_time: string;
  /** When this answer may change by itself: the next start or end. */
  next_change_at: string | null;
  safeguards: WxSafeguards;
  items: WxItem[];
}
