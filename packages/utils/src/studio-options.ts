/**
 * The partner studio OPTIONS — one catalogue that mWeb, the native app and the
 * Partner console all render (rule 56). Every surface shows the same groups in
 * the same order: the Partner console as sidebar groups, the apps as
 * collapsible sections on the Studio page, each with the same search.
 *
 * Framework-free data only: copy is a translation KEY, the icon is a semantic
 * name each app maps to its own glyph, and each destination is given in every
 * shape it has — an mWeb path, a native route, a Partner console path. An
 * option an app has no screen for yet opens the Partner console there instead.
 */
import { STUDIO_OPTIONS as STUDIO_MODES, type StudioMode } from './studio-mode';
import { STUDIO_OPTION_LIST } from './studio-catalogue';
import type {
  PartnerStudioMode,
  StudioGroupKey,
  StudioMenuSection,
  StudioOptionItem,
  StudioOptionsEntry,
  StudioSharedGroupKey,
} from './studio-options.types';

export type {
  PartnerStudioMode,
  StudioBadgeSource,
  StudioGroupKey,
  StudioMenuSection,
  StudioOptionIcon,
  StudioOptionItem,
  StudioOptionsEntry,
  StudioSharedGroupKey,
} from './studio-options.types';
export { STUDIO_OPTION_LIST };

/** A studio's options split into the food desk and everything else (the
 * shape the Partner sidebar used before every studio had groups). */
export interface StudioOptionGroups {
  main: StudioOptionItem[];
  food: StudioOptionItem[];
}

export const STUDIO_OPTIONS_ENTRY: Readonly<Record<PartnerStudioMode, StudioOptionsEntry>> = {
  VENUE: {
    labelKey: 'mweb.studioOptions.venueEntry',
    hintKey: 'mweb.studioOptions.venueEntryHint',
    path: '/venues/options',
    route: 'VenueOptions',
    portal: '/venues/options',
  },
  HOST: {
    labelKey: 'mweb.studioOptions.hostEntry',
    hintKey: 'mweb.studioOptions.hostEntryHint',
    path: '/host/options',
    route: 'HostOptions',
    portal: '/host/options',
  },
  CLUB: {
    labelKey: 'mweb.studioOptions.clubEntry',
    hintKey: 'mweb.studioOptions.clubEntryHint',
    path: '/clubs/options',
    route: 'ClubOptions',
    portal: '/club-admin/options',
  },
  ECOMM: {
    labelKey: 'mweb.studioOptions.brandEntry',
    hintKey: 'mweb.studioOptions.brandEntryHint',
    path: '/products/options',
    route: 'BrandOptions',
    portal: '/ecomm/options',
  },
};

/** Each studio's groups, top to bottom — the order every surface draws them in. */
export const STUDIO_GROUP_ORDER: Readonly<Record<PartnerStudioMode, readonly StudioGroupKey[]>> = {
  VENUE: ['insights', 'venues', 'pods', 'requests', 'food', 'smart', 'finance'],
  HOST: ['insights', 'pods', 'requests', 'profile', 'finance'],
  ECOMM: ['insights', 'brands', 'orders', 'finance'],
  CLUB: ['insights', 'clubs', 'requests', 'finance'],
};

/** A group's heading key: every group has one, Insights (the dashboard) included. */
export function studioGroupLabelKey(group: StudioGroupKey | StudioSharedGroupKey): string {
  return `studioMenu.group.${group}`;
}

const sharedOption = (
  group: StudioSharedGroupKey,
  key: string,
  copy: string,
  icon: StudioOptionItem['icon'],
  path: string,
  route: string,
): StudioOptionItem => ({
  key,
  group,
  icon,
  labelKey: `studioMenu.shared.${copy}`,
  hintKey: `studioMenu.shared.${copy}Hint`,
  infoKey: `studioMenu.info.${copy}`,
  termsKey: `studioMenu.terms.${copy}`,
  path,
  route,
  portal: path,
});

/**
 * The groups at the bottom of every studio, on every surface: MCP, Help, Gig
 * Jobs and Earn with Duncit. The same pages stay reachable from the apps' menu too.
 */
export const STUDIO_SHARED_SECTIONS: readonly StudioMenuSection[] = [
  {
    key: 'mcp',
    labelKey: studioGroupLabelKey('mcp'),
    items: [sharedOption('mcp', 'mcp', 'mcp', 'assistant', '/mcp', 'Mcp')],
  },
  {
    key: 'help',
    labelKey: studioGroupLabelKey('help'),
    items: [
      sharedOption('help', 'faqs', 'faqs', 'faqs', '/faqs', 'Faqs'),
      sharedOption('help', 'support', 'support', 'support', '/support', 'Support'),
      sharedOption('help', 'policies', 'policies', 'policies', '/policies', 'Policies'),
    ],
  },
  {
    key: 'gigs',
    labelKey: studioGroupLabelKey('gigs'),
    items: [
      sharedOption('gigs', 'gigs-browse', 'gigsBrowse', 'gigs', '/gigs', 'GigJobs'),
      sharedOption('gigs', 'gigs-post', 'gigsPost', 'create', '/gigs/new', 'GigJobForm'),
      sharedOption('gigs', 'gigs-mine', 'gigsMine', 'gigs', '/gigs/mine', 'MyGigJobs'),
    ],
  },
  {
    key: 'earn',
    labelKey: studioGroupLabelKey('earn'),
    items: [sharedOption('earn', 'earn', 'earn', 'earn', '/earn', 'Earn')],
  },
];

/** The studio a role-holder may be in: the mode's role must still be held. */
export function holdsStudio(mode: StudioMode, roles: readonly string[]): mode is PartnerStudioMode {
  return STUDIO_MODES.some(
    (option) => option.mode === mode && option.role !== undefined && roles.includes(option.role),
  );
}

/** The studio's All options entry for the studio the user is in, or `null`. */
export function studioOptionsEntryFor(
  mode: StudioMode,
  roles: readonly string[],
): StudioOptionsEntry | null {
  return holdsStudio(mode, roles) ? STUDIO_OPTIONS_ENTRY[mode] : null;
}

/** The word each studio's flags carry in their key (`studio_brand_orders`). */
const STUDIO_FLAG_WORD: Readonly<Record<PartnerStudioMode, string>> = {
  VENUE: 'venue',
  HOST: 'host',
  ECOMM: 'brand',
  CLUB: 'club',
};

/**
 * The feature flag that shows one Studio option on EVERY surface — the Partner
 * app, mWeb and the native app: `studio_<studio>_<option key>`, dashes as
 * underscores (`studio_venue_price_rules`). Each studio's staff console (Venues,
 * Hosts, Club Admins, Products) switches its own; the server seeds them on.
 */
export function studioOptionFlagKey(mode: PartnerStudioMode, optionKey: string): string {
  return ['studio', STUDIO_FLAG_WORD[mode], optionKey.replaceAll('-', '_')].join('_');
}

/** A public feature flag as the server lists it. */
export interface StudioFlagState {
  key: string;
  enabled?: boolean | null;
}

const offKeys = (flags: readonly StudioFlagState[]): Set<string> =>
  new Set(flags.filter((flag) => flag.enabled === false).map((flag) => flag.key));

const onKeys = (flags: readonly StudioFlagState[]): Set<string> =>
  new Set(flags.filter((flag) => flag.enabled === true).map((flag) => flag.key));

/**
 * The studio's options in catalogue order, minus Auto Pods while its flag is
 * off — the same list on the Partner console and the apps (an option an app
 * has no screen for opens the Partner console). `[]` when the user does not
 * hold the studio.
 *
 * Three kinds of flag, all from the server's public feature flags. For the
 * first two, a flag the server does not list counts as on, so a server without
 * the row keeps the option.
 *  - The option's Studio flag (studioOptionFlagKey) hides it on EVERY surface:
 *    the Partner console passes the flags as `flags`, the apps as `appFlags`.
 *  - The option's `appFlag` hides it in the apps only (`appFlags`); the
 *    Partner console never passes `appFlags`, so it keeps those options.
 *  - The option's `featureFlags` (Venue Smart) show it on EVERY surface only
 *    while one of them is listed AND on: unlisted counts as off, as the server
 *    refuses those features until Tech turns them on.
 */
export function studioOptionsFor(
  mode: StudioMode,
  roles: readonly string[],
  options: { autoPods: boolean; appFlags?: readonly StudioFlagState[]; flags?: readonly StudioFlagState[] },
): StudioOptionItem[] {
  if (!holdsStudio(mode, roles)) return [];
  const { autoPods, appFlags = [], flags = [] } = options;
  const appOff = offKeys(appFlags);
  const studioOff = offKeys([...appFlags, ...flags]);
  const featureOn = onKeys([...appFlags, ...flags]);
  return STUDIO_OPTION_LIST[mode].filter(
    (option) =>
      (autoPods || !option.autoPods) &&
      !(option.appFlag && appOff.has(option.appFlag)) &&
      !studioOff.has(studioOptionFlagKey(mode, option.key)) &&
      (!option.featureFlags || option.featureFlags.some((key) => featureOn.has(key))),
  );
}

/**
 * A studio's options under their groups, in the studio's group order; an empty
 * group is left out. The one rule the Partner sidebar, its All options page
 * and both apps' Studio pages draw from.
 */
export function studioMenuSections(
  mode: PartnerStudioMode,
  options: readonly StudioOptionItem[],
): StudioMenuSection[] {
  return STUDIO_GROUP_ORDER[mode]
    .map((key) => ({ key, labelKey: studioGroupLabelKey(key), items: options.filter((option) => option.group === key) }))
    .filter((section) => section.items.length > 0);
}

/** One option of a studio by its key, or `undefined`. */
export function findStudioOption(mode: PartnerStudioMode, key: string): StudioOptionItem | undefined {
  return STUDIO_OPTION_LIST[mode].find((option) => option.key === key);
}

/** Splits a studio's options into the food desk and everything else, each in
 * catalogue order. */
export function studioOptionGroups(options: readonly StudioOptionItem[]): StudioOptionGroups {
  return {
    main: options.filter((option) => option.group !== 'food'),
    food: options.filter((option) => option.group === 'food'),
  };
}
