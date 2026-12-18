import type { ReactElement } from 'react';
import { Route } from 'react-router';
import VenueFoodCouponsPage from '../venue-food-coupons-page/VenueFoodCouponsPage';
import VenueFoodMenuPage from '../venue-food-menu-page/VenueFoodMenuPage';
import VenueFoodOrdersPage from '../venue-food-orders-page/VenueFoodOrdersPage';
import VenueFoodDashboardPage from './VenueFoodDashboardPage';

/**
 * The Venue Studio's food desk pages. `authed` is the console's page wrapper
 * (sign-in, studio gate, page error boundary).
 */
export function venueFoodRoutes(authed: (page: ReactElement) => ReactElement) {
  return (
    <>
      <Route path="/venues/food-dashboard" element={authed(<VenueFoodDashboardPage />)} />
      <Route path="/venues/food-menu" element={authed(<VenueFoodMenuPage />)} />
      <Route path="/venues/food-orders" element={authed(<VenueFoodOrdersPage />)} />
      <Route path="/venues/food-coupons" element={authed(<VenueFoodCouponsPage />)} />
    </>
  );
}
