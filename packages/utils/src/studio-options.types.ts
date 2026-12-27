import type { StudioMode } from './studio-mode';
import type { VenueSmartFlagKey } from './venue-smart-flags';

export type PartnerStudioMode = Exclude<StudioMode, 'USER'>;

/** What an option is, by meaning — each app picks its own glyph. */
export type StudioOptionIcon =
  | 'dashboard'
  | 'venue'
  | 'pods'
  | 'create'
  | 'autopods'
  | 'calendar'
  | 'availability'
  | 'settings'
  | 'earnings'
  | 'publish'
  | 'change'
  | 'requests'
  | 'nearby'
  | 'verification'
  | 'wallet'
  | 'clubs'
  | 'monitoring'
  | 'brands'
  | 'integrations'
  | 'returns'
  | 'orders'
  | 'menu'
  | 'warehouses'
  | 'refunds'
  | 'categories'
  | 'chat'
  | 'drafts'
  | 'help'
  | 'faqs'
  | 'support'
  | 'policies'
  | 'gigs'
  | 'earn'
  // Venue Smart: the counter, the floor, paired devices and cameras.
  | 'pos'
  | 'tables'
  | 'devices'
  | 'cameras'
  // Venue Smart: review QR, feedback and the Google Business Profile.
  | 'reviews'
  // MCP: the partner's own AI assistant.
  | 'assistant'
  // Choose features: the switches of the partner's own menu.
  | 'features';

/**
 * The menu group an option sits under, on every surface: a sidebar group on
 * the Partner console, a collapsible section in the apps. `top` is the row of
 * options above the groups (Dashboard, and Calendar in the Venue Studio).
 */
export type StudioGroupKey =
  | 'insights'
  | 'venues'
  | 'pods'
  | 'requests'
  | 'food'
  | 'smart'
  | 'finance'
  | 'profile'
  | 'brands'
  | 'orders'
  | 'clubs';

/** The bottom groups every studio shares: MCP, Help, Gig Jobs, Earn with Duncit. */
export type StudioSharedGroupKey = 'mcp' | 'help' | 'gigs' | 'earn';

/** A count each app reads for an option's red badge (work waiting on the partner). */
export type StudioBadgeSource = 'venueRequests' | 'autoPods';

export interface StudioOptionItem {
  key: string;
  labelKey: string;
  /** The one-line hint under the title — what the option is for. */
  hintKey: string;
  /** The longer ⓘ explanation: a bottom sheet in the apps, a popover on the console. */
  infoKey: string;
  /** Comma-separated words the studio search also matches (payout → Withdrawal). */
  termsKey: string;
  icon: StudioOptionIcon;
  group: StudioGroupKey | StudioSharedGroupKey;
  /** mWeb path; absent → the option opens the Partner console (`portal`). */
  path?: string;
  /** Native route name (no params); absent → the option opens `portal`. */
  route?: string;
  /** Partner console path. */
  portal: string;
  /** Shown only while the `auto_pods` feature flag is on. */
  autoPods?: boolean;
  /** The count behind the option's badge, when it has one. */
  badge?: StudioBadgeSource;
  /** A Partner console page the apps have no screen for yet — the apps open it
   * in the Partner app. */
  consoleOnly?: boolean;
  /**
   * The Admin feature flag that shows this option in the apps (mWeb + native).
   * Off, the apps hide it; the Partner console always lists it.
   */
  appFlag?: string;
  /**
   * Feature flags that show this option on EVERY surface while at least one
   * is on. Unlike the Studio flag, a flag the server does not list counts as
   * OFF: Venue Smart ships switched off and shows only once Tech turns it on.
   */
  featureFlags?: readonly VenueSmartFlagKey[];
  /**
   * The partner may switch it off for themselves on Choose features. The rest
   * always show: setup, bookings, requests and money. The server's
   * OPTIONAL_VENUE_OPTIONS is its twin.
   */
  optional?: boolean;
}

/** One group of a studio's menu, its options in catalogue order. */
export interface StudioMenuSection {
  key: StudioGroupKey | StudioSharedGroupKey;
  /** The section heading; `null` for the `top` row, which has none. */
  labelKey: string | null;
  items: StudioOptionItem[];
}

/** Every studio's All options page — the page each app's Studio entry opens. */
export interface StudioOptionsEntry {
  labelKey: string;
  hintKey: string;
  path: string;
  route: string;
  portal: string;
}
