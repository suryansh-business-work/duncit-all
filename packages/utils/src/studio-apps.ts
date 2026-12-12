/**
 * The "Get the <app> app" card on the member apps: which of the five studio
 * apps (Venue Studio, Host Studio, Club Admin Studio, Brand Studio, Gig Jobs —
 * all built from app/studio-app) a screen advertises, its one line of copy,
 * and the store buttons it may show. mWeb (MUI) and the native app (Tamagui)
 * draw the card; the rule lives here so the two cannot disagree (rule 56).
 *
 * The apps come from the public `studioApps` query. A store URL is null until
 * the app is live on that store, so an app with neither is not advertised.
 */
import type { PartnerStudioMode } from './studio-options.types';

/** One studio app as the public `studioApps` query lists it — the fields the card reads. */
export interface StudioAppListing {
  /** venue, host, club, brand or gig. */
  studio: string;
  /** Its name on the stores. */
  name: string;
  /** The partner studio it opens on; null for Gig Jobs. */
  mode?: string | null;
  play_store_url?: string | null;
  app_store_url?: string | null;
}

export type StudioAppStore = 'PLAY' | 'APP_STORE';

/** One store button: where it goes and the copy key for its text. */
export interface StudioAppStoreLink {
  store: StudioAppStore;
  url: string;
  labelKey: string;
}

/** What the card draws: the app's name (server data), its one line, and its store buttons. */
export interface StudioAppPromo {
  studio: string;
  name: string;
  aboutKey: string;
  links: StudioAppStoreLink[];
}

/** Which app a screen advertises: a studio's Options screen its own studio's, Gig Jobs the Gig Jobs app. */
export type StudioAppTarget = { mode: PartnerStudioMode } | { studio: typeof GIG_STUDIO_APP };

/** The query mWeb sends (only the fields the card reads); the native app's codegen document asks for the same. */
export const STUDIO_APPS_QUERY = 'query StudioApps { studioApps { studio name mode play_store_url app_store_url } }';

/** The `studio` of the Gig Jobs app. */
export const GIG_STUDIO_APP = 'gig';

/** What each app is for, one line. An app this client has no line for is not advertised. */
const STUDIO_APP_ABOUT_KEY: ReadonlyMap<string, string> = new Map([
  ['venue', 'studioMenu.getApp.venue'],
  ['host', 'studioMenu.getApp.host'],
  ['club', 'studioMenu.getApp.club'],
  ['brand', 'studioMenu.getApp.brand'],
  ['gig', 'studioMenu.getApp.gig'],
]);

const STUDIO_APP_STORES: readonly {
  store: StudioAppStore;
  url: (app: StudioAppListing) => string | null | undefined;
  labelKey: string;
}[] = [
  {
    store: 'PLAY',
    url: (app) => app.play_store_url,
    labelKey: 'studioMenu.getApp.googlePlay',
  },
  {
    store: 'APP_STORE',
    url: (app) => app.app_store_url,
    labelKey: 'studioMenu.getApp.appStore',
  },
];

/** A store page the card may open: trimmed, https only — anything else counts as no link. */
function storeUrl(value: string | null | undefined): string | null {
  const url = (value ?? '').trim();
  return url.toLowerCase().startsWith('https://') ? url : null;
}

/** The app's store buttons, Google Play first; empty while it is live on neither store. */
export function studioAppStoreLinks(app: StudioAppListing): StudioAppStoreLink[] {
  return STUDIO_APP_STORES.flatMap(({ store, url, labelKey }) => {
    const href = storeUrl(url(app));
    return href ? [{ store, url: href, labelKey }] : [];
  });
}

/** Whether the app can be downloaded from at least one store. */
export function hasStudioAppStoreLink(app: StudioAppListing): boolean {
  return studioAppStoreLinks(app).length > 0;
}

/**
 * The card a screen shows, or null when there is nothing to advertise: no
 * such app, no store link yet, or an app this client has no copy for.
 */
export function studioAppPromo(
  apps: readonly StudioAppListing[] | null | undefined,
  target: StudioAppTarget,
): StudioAppPromo | null {
  const app = (apps ?? []).find((item) =>
    'mode' in target ? item.mode === target.mode : item.studio === target.studio,
  );
  if (!app || !hasStudioAppStoreLink(app)) return null;
  const aboutKey = STUDIO_APP_ABOUT_KEY.get(app.studio);
  if (!aboutKey) return null;
  return { studio: app.studio, name: app.name, aboutKey, links: studioAppStoreLinks(app) };
}
