import { Route } from 'react-router';
import {
  mountDirectoryPortal,
  VenueEditorPage,
  VenuesPage,
  VENUES_SPEC,
} from '@duncit/entity-consoles';
import { VENUE_KIT_BUNDLE, VENUE_PLANS_BUNDLE } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { EventRequestsPage, StudioOptionFlagsPage } from '@duncit/shell';
import { appConfig } from './config/app-config';
import VenueRecordPage from './VenueRecordPage';
import VenuePlansPage from './pages/venue-plans';

/**
 * The venues console — admin's Venues section, on its own subdomain.
 *
 * The list, the record and the editor are all here: a venue is registered,
 * corrected and re-configured from one place, and every field that moves is
 * appended to the record's change log.
 */
mountDirectoryPortal({
  appConfig,
  spec: VENUES_SPEC,
  devPort: 2030,
  subdomain: 'venues',
  logsPortal: logs.portal.venues,
  // Plans reads the shared venuePlans.* copy the website does, and the old Venue Kit requests their venueKit.*.
  i18nFallback: { ...VENUE_KIT_BUNDLE, ...VENUE_PLANS_BUNDLE },
  console: {
    listPath: '/venues',
    nav: [
      { label: 'Venues', labelKey: 'shell.nav.venues', to: '/venues', icon: 'storefront' },
      { label: 'Event Requests', labelKey: 'shell.nav.eventRequests', to: '/event-requests', icon: 'calendar' },
      { label: 'Plans', labelKey: 'shell.nav.venuePlans', to: '/plans', icon: 'inventory' },
      // Show or hide each Venue Studio option in the Partner app, mWeb and native.
      { label: 'Studio Options', labelKey: 'shell.nav.studioOptions', to: '/studio-options', icon: 'tune' },
    ],
    routes: (authed) => (
      <>
        {/* Static before dynamic so /venues/new is never read as a venue id. */}
        <Route path="/venues/new" element={authed(<VenueEditorPage />)} />
        <Route path="/venues" element={authed(<VenuesPage />)} />
        <Route path="/plans" element={authed(<VenuePlansPage />)} />
        {/* The page's first address, when the kit was sold on its own. */}
        <Route path="/venue-kit" element={authed(<VenuePlansPage />)} />
        <Route path="/studio-options" element={authed(<StudioOptionFlagsPage studio="VENUE" />)} />
        <Route path="/event-requests" element={authed(<EventRequestsPage targetType="VENUE" scope="console" />)} />
        <Route path="/venues/:venueId" element={authed(<VenueRecordPage />)} />
        <Route path="/venues/:venueId/edit" element={authed(<VenueEditorPage />)} />
      </>
    ),
  },
});
