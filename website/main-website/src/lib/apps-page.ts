/**
 * duncit.com/apps: which apps the page shows, in what order, with which copy,
 * images and download links.
 *
 * The Duncit app comes first, with the store pages Admin branding holds and
 * mWeb. The studio apps follow in the server's order (the public `studioApps`
 * query), each with a store button once a version is live there; they have no
 * web app. When the build could not read that list, every studio app this page
 * has copy for still shows, as coming soon everywhere, which is never a link
 * to a page that does not open. A studio the page has no copy for is left out.
 *
 * The keys below are written out in full on purpose: the translation-key check
 * only counts a key it can find as a literal.
 */
import { crmEmailTemplateSlug } from '@duncit/utils';
import type { SiteStudioApp } from '@duncit/brand/studio-apps';
import { VENUE_SMART_LINES } from '@duncit/brand/venue-smart';

export type AppPlatform = 'android' | 'ios' | 'web';

export interface AppScreenKeys {
  title: string;
  tiles: readonly [string, string, string, string];
  rows: readonly [string, string];
}

export interface AppCopyKeys {
  name: string;
  description: string;
  features: readonly [string, string, string];
  /** The drawn screen of a studio app; null for the Duncit app, which shows its real screens. */
  screen: AppScreenKeys | null;
}

/** The `id` of the Duncit app itself. */
export const MEMBER_APP = 'duncit';

const studioCopy = (
  name: string,
  description: string,
  features: AppCopyKeys['features'],
  screen: AppScreenKeys,
): AppCopyKeys => ({ name, description, features, screen });

export const APP_COPY: Readonly<Record<string, AppCopyKeys>> = {
  duncit: {
    name: 'website.main.apps.items.duncit.name',
    description: 'website.main.apps.items.duncit.description',
    features: [
      'website.main.apps.items.duncit.feature1',
      'website.main.apps.items.duncit.feature2',
      'website.main.apps.items.duncit.feature3',
    ],
    screen: null,
  },
  venue: studioCopy(
    'website.main.apps.items.venue.name',
    'website.main.apps.items.venue.description',
    ['website.main.apps.items.venue.feature1', 'website.main.apps.items.venue.feature2', 'website.main.apps.items.venue.feature3'],
    {
      title: 'website.main.apps.items.venue.screenTitle',
      tiles: [
        'website.main.apps.items.venue.tile1',
        'website.main.apps.items.venue.tile2',
        'website.main.apps.items.venue.tile3',
        'website.main.apps.items.venue.tile4',
      ],
      rows: ['website.main.apps.items.venue.row1', 'website.main.apps.items.venue.row2'],
    },
  ),
  host: studioCopy(
    'website.main.apps.items.host.name',
    'website.main.apps.items.host.description',
    ['website.main.apps.items.host.feature1', 'website.main.apps.items.host.feature2', 'website.main.apps.items.host.feature3'],
    {
      title: 'website.main.apps.items.host.screenTitle',
      tiles: [
        'website.main.apps.items.host.tile1',
        'website.main.apps.items.host.tile2',
        'website.main.apps.items.host.tile3',
        'website.main.apps.items.host.tile4',
      ],
      rows: ['website.main.apps.items.host.row1', 'website.main.apps.items.host.row2'],
    },
  ),
  club: studioCopy(
    'website.main.apps.items.club.name',
    'website.main.apps.items.club.description',
    ['website.main.apps.items.club.feature1', 'website.main.apps.items.club.feature2', 'website.main.apps.items.club.feature3'],
    {
      title: 'website.main.apps.items.club.screenTitle',
      tiles: [
        'website.main.apps.items.club.tile1',
        'website.main.apps.items.club.tile2',
        'website.main.apps.items.club.tile3',
        'website.main.apps.items.club.tile4',
      ],
      rows: ['website.main.apps.items.club.row1', 'website.main.apps.items.club.row2'],
    },
  ),
  brand: studioCopy(
    'website.main.apps.items.brand.name',
    'website.main.apps.items.brand.description',
    ['website.main.apps.items.brand.feature1', 'website.main.apps.items.brand.feature2', 'website.main.apps.items.brand.feature3'],
    {
      title: 'website.main.apps.items.brand.screenTitle',
      tiles: [
        'website.main.apps.items.brand.tile1',
        'website.main.apps.items.brand.tile2',
        'website.main.apps.items.brand.tile3',
        'website.main.apps.items.brand.tile4',
      ],
      rows: ['website.main.apps.items.brand.row1', 'website.main.apps.items.brand.row2'],
    },
  ),
  gig: studioCopy(
    'website.main.apps.items.gig.name',
    'website.main.apps.items.gig.description',
    ['website.main.apps.items.gig.feature1', 'website.main.apps.items.gig.feature2', 'website.main.apps.items.gig.feature3'],
    {
      title: 'website.main.apps.items.gig.screenTitle',
      tiles: [
        'website.main.apps.items.gig.tile1',
        'website.main.apps.items.gig.tile2',
        'website.main.apps.items.gig.tile3',
        'website.main.apps.items.gig.tile4',
      ],
      rows: ['website.main.apps.items.gig.row1', 'website.main.apps.items.gig.row2'],
    },
  ),
};

/** Each platform's label and button keys, in the order the page lists them. */
export const PLATFORM_KEYS: Readonly<Record<AppPlatform, { label: string; open: string; icon: string }>> = {
  android: { label: 'website.main.apps.platforms.android', open: 'website.main.apps.open.android', icon: 'fa-brands fa-google-play' },
  ios: { label: 'website.main.apps.platforms.ios', open: 'website.main.apps.open.ios', icon: 'fa-brands fa-apple' },
  web: { label: 'website.main.apps.platforms.web', open: 'website.main.apps.open.web', icon: 'fa-solid fa-globe' },
};

export interface AppLink {
  platform: AppPlatform;
  /** Where to get it; null while it is coming soon there. */
  url: string | null;
}

export interface AppsPageEntry {
  id: string;
  /** The server's name for a studio app; null to use the copy's. */
  serverName: string | null;
  member: boolean;
  icon: string;
  feature: string;
  links: AppLink[];
  /** Whether it can be had anywhere yet. */
  live: boolean;
  copy: AppCopyKeys;
}

/** The Duncit app's own addresses: its two store pages (Admin branding) and mWeb. */
export interface MemberAppLinks {
  android: string | null | undefined;
  ios: string | null | undefined;
  web: string | null | undefined;
}

/** A store page is always https; anything else is not put behind a button. */
const storePage = (url: string | null | undefined): string | null => {
  const value = (url ?? '').trim();
  return value.startsWith('https://') ? value : null;
};

const STUDIO_IDS = Object.keys(APP_COPY).filter((id) => id !== MEMBER_APP);

function entry(id: string, serverName: string | null, urls: Record<AppPlatform, string | null>): AppsPageEntry {
  const links = (Object.keys(PLATFORM_KEYS) as AppPlatform[]).map((platform) => ({ platform, url: urls[platform] }));
  return {
    id,
    serverName,
    member: id === MEMBER_APP,
    icon: `/apps/${id}/icon.webp`,
    feature: `/apps/${id}/feature.webp`,
    links,
    live: links.some((link) => link.url !== null),
    copy: APP_COPY[id],
  };
}

export function appsPageEntries(member: MemberAppLinks, studios: readonly SiteStudioApp[]): AppsPageEntry[] {
  const memberEntry = entry(MEMBER_APP, null, {
    android: storePage(member.android),
    ios: storePage(member.ios),
    // mWeb is a local http address in development; it only has to be set.
    web: (member.web ?? '').trim() || null,
  });
  const fromServer = studios.filter((app) => app.studio !== MEMBER_APP && Object.hasOwn(APP_COPY, app.studio));
  const studioEntries =
    studios.length > 0
      ? fromServer.map((app) =>
          entry(app.studio, app.name.trim() || null, {
            android: storePage(app.play_store_url),
            ios: storePage(app.app_store_url),
            web: null,
          }),
        )
      : STUDIO_IDS.map((id) => entry(id, null, { android: null, ios: null, web: null }));
  return [memberEntry, ...studioEntries];
}

/** The studio app Venue Smart lives in. */
const VENUE_APP = 'venue';

/** One line of an app's "What you can do" list: its copy key, and the Venue Smart flag it shows under, if any. */
export interface AppFeatureLine {
  key: string;
  flag?: string;
}

/**
 * An app's "What you can do" list: its own features, and for Venue Studio
 * EVERY Venue Smart line with its flag. The build writes them all, marked
 * (data-venue-smart); the site server takes out the lines whose Tech portal
 * flag is off as it serves the page (venue-smart-live.ts), so a flag flip
 * shows within about a minute and no build bakes in the flags of its day.
 */
export const appFeatureLines = (entry: Pick<AppsPageEntry, 'id' | 'copy'>): AppFeatureLine[] => [
  ...entry.copy.features.map((key) => ({ key })),
  ...(entry.id === VENUE_APP ? VENUE_SMART_LINES.map(({ key, flag }) => ({ key, flag })) : []),
];

/** The base of every app's own page. */
export const APPS_PAGE = '/apps';

/**
 * An app's address word: its display name, lower case, other characters one
 * dash ("Venue Studio" → venue-studio), with the shared slug rule. A name with
 * no Latin letter or digit falls back to the app's id.
 */
export const appSlug = (id: string, name: string): string => crmEmailTemplateSlug(name) || id;

/** An app's own page: /apps/<slug>. */
export const appDetailPath = (slug: string): string => `${APPS_PAGE}/${slug}`;

/** The slug an /apps/<slug> address names; '' for any other address. */
export function appSlugFromPath(pathname: string): string {
  return /^\/apps\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(pathname)?.[1] ?? '';
}

export interface NamedApp {
  entry: AppsPageEntry;
  name: string;
  slug: string;
}

/** Each app with its display name and a slug no other app has (a clash keeps the second app's id on the end). */
export function namedApps(entries: readonly AppsPageEntry[], t: (key: string) => string): NamedApp[] {
  const taken = new Set<string>();
  return entries.map((entry) => {
    const name = entry.serverName ?? t(entry.copy.name);
    const base = appSlug(entry.id, name);
    const slug = taken.has(base) ? `${base}-${entry.id}` : base;
    taken.add(slug);
    return { entry, name, slug };
  });
}

/** What the HTML server needs to find an app's built page: its id, and the slug it was built under. */
export interface AppsManifestItem {
  id: string;
  slug: string;
}

export const APPS_MANIFEST = '/apps-manifest.json';

export const appsManifest = (apps: readonly NamedApp[]): AppsManifestItem[] => apps.map(({ entry, slug }) => ({ id: entry.id, slug }));

/** Pexels photos the apps pages are dressed in (compressed by Pexels' own CDN at the width asked for). */
const pexels = (id: number, width: number): string =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${width}`;

export const APPS_IMAGES = {
  /** /apps: people with their phones. */
  hero: pexels(4920851, 1600),
} as const;
