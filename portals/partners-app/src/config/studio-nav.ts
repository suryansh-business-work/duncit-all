import type { AppNavItem, NavBadge } from '@duncit/shell';
import {
  STUDIO_OPTIONS_ENTRY,
  STUDIO_SHARED_SECTIONS,
  studioMenuSections,
  studioOptionsFor,
  type StudioFlagState,
  type StudioMenuSection,
  type StudioOptionIcon,
  type StudioOptionItem,
} from '@duncit/utils';
import type { PartnerSection } from './partner-sections';

/**
 * The Partner console sidebar's studio part, drawn from the shared Studio
 * catalogue (@duncit/utils studio-options): the same groups, order, labels and
 * hints the apps' Studio pages show, and the Help / Gig Jobs / Earn tail.
 */

/** Waiting work per studio option key; a missing key shows no badge. */
export type OptionBadges = Readonly<Record<string, NavBadge | null | undefined>>;

/** The shell's glyph (an AppIcon name) for each option the catalogue names by meaning. */
const OPTION_NAV_ICON: Readonly<Record<StudioOptionIcon, string>> = {
  dashboard: 'dashboard',
  venue: 'storefront',
  pods: 'community',
  create: 'widgets',
  autopods: 'ai',
  calendar: 'calendar',
  availability: 'tune',
  settings: 'settings',
  earnings: 'payments',
  publish: 'language',
  change: 'compare',
  requests: 'host-request',
  nearby: 'location',
  verification: 'verified-user',
  wallet: 'wallet',
  clubs: 'groups',
  monitoring: 'insights',
  brands: 'marketplace',
  integrations: 'hub',
  returns: 'inventory',
  orders: 'orders',
  menu: 'menuBook',
  warehouses: 'warehouse',
  refunds: 'revenue',
  categories: 'widgets',
  chat: 'chat',
  drafts: 'article',
  help: 'help',
  faqs: 'help',
  support: 'support',
  policies: 'policy',
  gigs: 'work',
  earn: 'volunteer-activism',
  pos: 'receipt',
  tables: 'menuBook',
  devices: 'installMobile',
  cameras: 'movie',
  reviews: 'feedback',
};

/** Each menu group's glyph in the sidebar. */
const GROUP_NAV_ICON: Readonly<Record<StudioMenuSection['key'], string>> = {
  insights: 'insights',
  venues: 'storefront',
  pods: 'community',
  requests: 'host-request',
  food: 'menuBook',
  smart: 'ai',
  finance: 'payments',
  profile: 'people',
  brands: 'marketplace',
  orders: 'orders',
  clubs: 'groups',
  help: 'help',
  gigs: 'work',
  earn: 'volunteer-activism',
};

const optionNavItem = (option: StudioOptionItem, badges?: OptionBadges): AppNavItem => {
  const badge = badges?.[option.key];
  return {
    label: option.labelKey,
    labelKey: option.labelKey,
    caption: option.hintKey,
    captionKey: option.hintKey,
    keywordsKey: option.termsKey,
    to: option.portal,
    icon: OPTION_NAV_ICON[option.icon],
    ...(badge ? { badge } : {}),
  };
};

/** A menu section as a collapsible sidebar group (its heading is the catalogue's). */
const groupNavItem = (section: StudioMenuSection, badges?: OptionBadges): AppNavItem => ({
  label: section.labelKey ?? section.key,
  labelKey: section.labelKey ?? undefined,
  icon: GROUP_NAV_ICON[section.key],
  children: section.items.map((option) => optionNavItem(option, badges)),
});

/**
 * MCP: connecting Claude or ChatGPT to the studios a partner runs. A Partner
 * console page only — the apps' Studio catalogue does not list it.
 */
export const MCP_NAV: AppNavItem = {
  label: 'partners.mcp.nav',
  labelKey: 'partners.mcp.nav',
  caption: 'partners.mcp.navHint',
  captionKey: 'partners.mcp.navHint',
  to: '/mcp',
  icon: 'hub',
};

/**
 * MCP, then Help, Gig Jobs and Earn with Duncit — the groups every studio ends
 * with, the last three from the same catalogue the apps' Studio pages render.
 * Earn stays the highlighted card pinned to the sidebar's foot.
 */
export function sharedTail(): AppNavItem[] {
  return [MCP_NAV, ...sharedCatalogueTail()];
}

function sharedCatalogueTail(): AppNavItem[] {
  return STUDIO_SHARED_SECTIONS.map((section) => {
    if (section.key !== 'earn') return groupNavItem(section);
    const earn = section.items[0];
    return {
      label: earn?.labelKey ?? section.key,
      labelKey: earn?.labelKey,
      caption: earn?.hintKey,
      captionKey: earn?.hintKey,
      to: earn?.portal ?? '/earn',
      icon: GROUP_NAV_ICON.earn,
      featured: true,
      pinBottom: true,
    };
  });
}

/**
 * A studio's sidebar, the same groups in the same order as its All options page
 * and the apps' Studio: All options, then each group, collapsible, starting
 * with Insights (the dashboard). Auto Pods follows its
 * flag exactly as the All options page does, and an option whose Studio flag
 * is off (`flags`) is left out; an empty group is left out.
 */
export function studioNestedNavItems(
  section: PartnerSection,
  autoPods: boolean,
  badges?: OptionBadges,
  flags?: readonly StudioFlagState[],
): AppNavItem[] {
  const entry = STUDIO_OPTIONS_ENTRY[section.mode];
  const sections = studioMenuSections(
    section.mode,
    studioOptionsFor(section.mode, [section.role], { autoPods, flags }),
  );
  const allOptions: AppNavItem = { label: 'studioMenu.allOptions', labelKey: 'studioMenu.allOptions', to: entry.portal, icon: 'widgets' };
  return [allOptions, ...sections.map((menu) => groupNavItem(menu, badges))];
}

