import { Route } from 'react-router';
import type { VenueSmartTool } from '../../pages/venue-smart-page';
import { VenueSmartPage } from './lazyPages';
import { withAuth } from './routeGuards';

/** Each Venue Smart path the shared Studio catalogue lists (`/venues/smart/*`), with one table's and one camera's own page, and the venue's plans. */
export const VENUE_SMART_ROUTES: ReadonlyArray<readonly [path: string, tool: VenueSmartTool]> = [
  ['/venues/plans', 'plans'],
  ['/venues/smart/live-desk', 'live-desk'],
  ['/venues/smart/pos', 'pos'],
  ['/venues/smart/kitchen', 'kitchen'],
  ['/venues/smart/pos-settings', 'pos-settings'],
  ['/venues/smart/tables', 'tables'],
  ['/venues/smart/tables/:id', 'table'],
  ['/venues/smart/devices', 'devices'],
  ['/venues/smart/cameras', 'cameras'],
  ['/venues/smart/cameras/:id', 'camera'],
  ['/venues/smart/insights', 'insights'],
  ['/venues/smart/reputation', 'reputation'],
];

/**
 * The Venue Studio's Venue Smart pages, signed in — the Partners console's
 * routes on mWeb. Each tool gates its own Venue Smart flag, so a switched-off
 * feature shows its off state, not a 404.
 */
export function venueSmartRoutes() {
  return VENUE_SMART_ROUTES.map(([path, tool]) => <Route key={path} path={path} element={withAuth(<VenueSmartPage tool={tool} />)} />);
}
