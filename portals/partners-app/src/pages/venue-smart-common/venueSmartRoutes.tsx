import type { ReactElement } from 'react';
import { Route } from 'react-router';
import VenueFeaturesPage from '../venue-features-page';
import VenuePlansPage from '../venue-plans-page';
import VenueSmartCameraPage from '../venue-smart-cameras-page/VenueSmartCameraPage';
import VenueSmartCamerasPage from '../venue-smart-cameras-page/VenueSmartCamerasPage';
import VenueSmartDevicesPage from '../venue-smart-devices-page/VenueSmartDevicesPage';
import VenueSmartInsightsPage from '../venue-smart-insights-page/VenueSmartInsightsPage';
import VenueSmartKitchenPage from '../venue-smart-kitchen-page/VenueSmartKitchenPage';
import VenueSmartLiveDeskPage from '../venue-smart-live-desk-page/VenueSmartLiveDeskPage';
import VenueSmartPosPage from '../venue-smart-pos-page/VenueSmartPosPage';
import VenueSmartPosSettingsPage from '../venue-smart-pos-settings-page/VenueSmartPosSettingsPage';
import VenueSmartReputationPage from '../venue-smart-reputation-page/VenueSmartReputationPage';
import VenueSmartTablePage from '../venue-smart-tables-page/VenueSmartTablePage';
import VenueSmartTablesPage from '../venue-smart-tables-page/VenueSmartTablesPage';

/**
 * The Venue Studio's Venue Smart pages, at the paths the shared Studio
 * catalogue lists (`/venues/smart/*`), and the plans that open them. `authed` is the console's page wrapper
 * (sign-in, studio gate, page error boundary); each page gates its own
 * Venue Smart flag, so a switched-off feature shows its off state, not a 404.
 */
export function venueSmartRoutes(authed: (page: ReactElement) => ReactElement) {
  return (
    <>
      <Route path="/venues/plans" element={authed(<VenuePlansPage />)} />
      <Route path="/venues/features" element={authed(<VenueFeaturesPage />)} />
      <Route path="/venues/smart/live-desk" element={authed(<VenueSmartLiveDeskPage />)} />
      <Route path="/venues/smart/pos" element={authed(<VenueSmartPosPage />)} />
      <Route path="/venues/smart/kitchen" element={authed(<VenueSmartKitchenPage />)} />
      <Route path="/venues/smart/pos-settings" element={authed(<VenueSmartPosSettingsPage />)} />
      <Route path="/venues/smart/tables" element={authed(<VenueSmartTablesPage />)} />
      <Route path="/venues/smart/tables/:id" element={authed(<VenueSmartTablePage />)} />
      <Route path="/venues/smart/devices" element={authed(<VenueSmartDevicesPage />)} />
      <Route path="/venues/smart/cameras" element={authed(<VenueSmartCamerasPage />)} />
      <Route path="/venues/smart/cameras/:id" element={authed(<VenueSmartCameraPage />)} />
      <Route path="/venues/smart/insights" element={authed(<VenueSmartInsightsPage />)} />
      <Route path="/venues/smart/reputation" element={authed(<VenueSmartReputationPage />)} />
    </>
  );
}
