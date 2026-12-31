import {
  STUDIO_OPTIONS_ENTRY,
  findStudioOption,
  studioPathOfRoute,
  type PartnerStudioMode,
  type StudioTabName,
} from '@duncit/utils';

/** The studio home's own tabs, named in its address (`/host/options?view=studio`); the dashboard needs none. */
export type StudioView = 'dashboard' | 'studio' | 'account' | 'more';

const VIEWS: Partial<Record<StudioTabName, StudioView>> = { StudioTab: 'studio', AccountTab: 'account', MoreTab: 'more' };

/** Venue Smart's tabs are pages of their own on the web, by their native route. */
const PAGES: Partial<Record<StudioTabName, string>> = { OrdersTab: 'VenueSmartKitchen', PosTab: 'VenueSmartPos', TablesTab: 'VenueSmartFloor' };

/** A studio option's page, by its catalogue key; the studio's home for one the catalogue does not list. */
export const studioOptionPath = (mode: PartnerStudioMode, key: string): string =>
  findStudioOption(mode, key)?.path ?? STUDIO_OPTIONS_ENTRY[mode].path;

/** The same, by its native route. */
export const studioRoutePath = (mode: PartnerStudioMode, route: string): string =>
  studioPathOfRoute(route) ?? STUDIO_OPTIONS_ENTRY[mode].path;

/** Where a studio tab leads. */
export function studioTabPath(mode: PartnerStudioMode, tab: StudioTabName): string {
  const home = STUDIO_OPTIONS_ENTRY[mode].path;
  const page = PAGES[tab];
  if (page) return studioRoutePath('VENUE', page);
  const view = VIEWS[tab];
  return view ? `${home}?view=${view}` : home;
}

/** What the studio home shows: the tab its address names, the options for a search, else the dashboard. */
export function studioView(params: URLSearchParams): StudioView {
  if (params.get('search') === '1') return 'studio';
  const view = params.get('view');
  return Object.values(VIEWS).find((known) => known === view) ?? 'dashboard';
}

const strip = (pathname: string) => pathname.replace(/\/$/, '');

/** The studio whose tab bar a page carries: its home, and Venue Smart's Orders, POS and Tables pages; null elsewhere. */
export function studioOfPath(pathname: string): PartnerStudioMode | null {
  const path = strip(pathname);
  const modes = Object.keys(STUDIO_OPTIONS_ENTRY) as PartnerStudioMode[];
  const home = modes.find((mode) => STUDIO_OPTIONS_ENTRY[mode].path === path);
  if (home) return home;
  const smart = Object.values(PAGES).some((route) => studioRoutePath('VENUE', route) === path);
  return smart ? 'VENUE' : null;
}
