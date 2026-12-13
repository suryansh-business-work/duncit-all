/**
 * The apps Admin > Login Pages configures, in sidebar order. `duncit` is the
 * member app (mWeb + native), whose login backdrop lives on Branding's fields;
 * every other entry is a studio app, keyed by its AppBuildApp on the server
 * (studioLoginSlides / updateStudioLoginSlides).
 */
export type StudioLoginApp = 'VENUE' | 'HOST' | 'CLUB' | 'BRAND' | 'GIG';

export interface LoginPageApp {
  /** The URL segment: /login-pages/<id>. */
  id: string;
  /** The studio app on the server; null for the Duncit app. */
  app: StudioLoginApp | null;
  /** Its name, as a copy key. */
  nameKey: string;
}

export const LOGIN_PAGE_APPS: readonly LoginPageApp[] = [
  { id: 'duncit', app: null, nameKey: 'admin.loginPages.apps.duncit' },
  { id: 'venue', app: 'VENUE', nameKey: 'admin.loginPages.apps.venue' },
  { id: 'host', app: 'HOST', nameKey: 'admin.loginPages.apps.host' },
  { id: 'club', app: 'CLUB', nameKey: 'admin.loginPages.apps.club' },
  { id: 'brand', app: 'BRAND', nameKey: 'admin.loginPages.apps.brand' },
  { id: 'gig', app: 'GIG', nameKey: 'admin.loginPages.apps.gig' },
];

/** The app at a URL segment, or undefined for one this page does not know. */
export const loginPageApp = (id: string | undefined): LoginPageApp | undefined => LOGIN_PAGE_APPS.find((entry) => entry.id === id);
