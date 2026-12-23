/**
 * Website portal › Banners: offer strips above the header and banners on any
 * page. They are drawn by the website-experience renderer (@duncit/brand) and
 * counted in its figures under the kind BANNER, but they are their own records
 * with their own console; Website Campaigns and Occasions never see them.
 */

export const BANNER_KINDS = ['STRIP', 'PAGE'] as const;
export type BannerKind = (typeof BANNER_KINDS)[number];

/** The component type each kind is drawn as. */
export const BANNER_TYPE: Readonly<Record<BannerKind, 'OFFER_STRIP' | 'PAGE_BANNER'>> = { STRIP: 'OFFER_STRIP', PAGE: 'PAGE_BANNER' };

/** Where on a page a page banner goes: below the header, between its sections, above the footer. */
export const BANNER_POSITIONS = ['TOP', 'MIDDLE', 'BOTTOM'] as const;
export type BannerPosition = (typeof BANNER_POSITIONS)[number];

export const BANNER_PLACEMENT = { TOP: 'PAGE_TOP', MIDDLE: 'PAGE_MIDDLE', BOTTOM: 'PAGE_BOTTOM' } as const satisfies Record<BannerPosition, string>;
export const STRIP_PLACEMENT = 'TOP_BAR';

/** Colour themes; the colours themselves are tokens in the renderer's stylesheet. */
export const BANNER_THEMES = ['BRAND', 'SUNSET', 'ROYAL', 'OCEAN', 'FOREST', 'GOLD', 'MIDNIGHT', 'SITE'] as const;
export type BannerTheme = (typeof BANNER_THEMES)[number];

export const STRIP_ICONS = ['NONE', 'GIFT', 'OFFER', 'MEGAPHONE', 'STAR', 'BOLT', 'CELEBRATION', 'PERCENT', 'ROCKET', 'INFO'] as const;
export type StripIcon = (typeof STRIP_ICONS)[number];

export const STRIP_ANIMATIONS = ['NONE', 'MARQUEE', 'PULSE', 'SHINE', 'BOUNCE'] as const;
export type StripAnimation = (typeof STRIP_ANIMATIONS)[number];

export const MARQUEE_SPEEDS = ['SLOW', 'NORMAL', 'FAST'] as const;
export type MarqueeSpeed = (typeof MARQUEE_SPEEDS)[number];

export const MARQUEE_DIRECTIONS = ['LEFT', 'RIGHT'] as const;
export type MarqueeDirection = (typeof MARQUEE_DIRECTIONS)[number];

export const PAGE_BANNER_STYLES = ['PLAIN', 'IMAGE'] as const;
export type PageBannerStyle = (typeof PAGE_BANNER_STYLES)[number];

/** The limits both the console (@duncit/forms/schemas website-banner) and this server hold to. */
export const BANNER_LIMITS = {
  name: 80,
  text: 160,
  heading: 120,
  body: 400,
  label: 40,
  alt: 160,
  url: 1000,
  pages: 30,
  priority: 9999,
} as const;

/** How long a closed banner stays away from that visitor. */
export const BANNER_DISMISS_HOURS = 24;

/** The tracking id's two letters: TS for a top strip, PB for a page banner. */
export const TRACK_PREFIX: Readonly<Record<BannerKind, string>> = { STRIP: 'TS', PAGE: 'PB' };
