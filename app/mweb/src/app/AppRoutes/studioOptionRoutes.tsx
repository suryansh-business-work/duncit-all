import type { JSX } from 'react';
import { Navigate, Route, useParams } from 'react-router';
import { STUDIO_OPTION_LIST, type PartnerStudioMode } from '@duncit/utils';
import {
  BannerKitPage,
  BannersPage,
  BrandDeletionRefundsPage,
  BrandDetailsPage,
  BrandIntegrationsPage,
  BrandListPage,
  BrandReturnsPage,
  BrandStudioPage,
  BrandWizardStudioPage,
  HostEventRequestsPage,
  VenueAmenitiesPage,
  VenueCalendarPage,
  VenueLeavesPage,
  VenueOpeningHoursPage,
  VenuePriceRulesPage,
  VenueTypeCapacityPage,
} from './lazyPages';
import { MovedRoute } from './routeGuards';
import { withStudioPage } from './StudioPageGate';

/** The mWeb page of every Studio option an Admin flag can switch off. */
export const STUDIO_OPTION_PAGES: Readonly<Record<string, JSX.Element>> = {
  '/host/event-requests': <HostEventRequestsPage />,
  '/host/banner-kit': <BannerKitPage entity="HOST" />,
  '/host/banners': <BannersPage entity="HOST" />,
  '/venues/calendar': <VenueCalendarPage />,
  '/venues/price-rules': <VenuePriceRulesPage />,
  '/venues/type-capacity': <VenueTypeCapacityPage />,
  '/venues/opening-hours': <VenueOpeningHoursPage />,
  '/venues/amenities': <VenueAmenitiesPage />,
  '/venues/leaves': <VenueLeavesPage />,
  '/venues/banner-kit': <BannerKitPage entity="VENUE" />,
  '/venues/banners': <BannersPage entity="VENUE" />,
  '/products/brands': <BrandListPage />,
  '/products/integrations': <BrandIntegrationsPage />,
  '/products/returns': <BrandReturnsPage />,
  '/products/deletion-refunds': <BrandDeletionRefundsPage />,
};

/** The Partner app's address of a brand, which its setup pages link back to. */
function BrandHomeRedirect() {
  const { brandId } = useParams();
  return <Navigate to={`/products/brands/${brandId}`} replace />;
}

/** A page one step inside an option: it opens and closes with that option's flag. */
export const STUDIO_OPTION_DETAIL_PAGES: Readonly<Record<string, Readonly<Record<string, JSX.Element>>>> = {
  '/products/brands': {
    '/products/brands/:brandId': <BrandDetailsPage />,
    '/ecomm-brand': <MovedRoute to="/products/brands" />,
    '/ecomm-brand/integrations': <MovedRoute to="/products/integrations" />,
    '/ecomm-brand/new': <BrandWizardStudioPage />,
    '/ecomm-brand/:brandId': <BrandHomeRedirect />,
    '/ecomm-brand/:brandId/edit': <BrandWizardStudioPage />,
    '/ecomm-brand/:brandId/settings': <BrandStudioPage page="settings" />,
    '/ecomm-brand/:brandId/products': <BrandStudioPage page="products" />,
    '/ecomm-brand/:brandId/products/new': <BrandStudioPage page="product-editor" />,
    '/ecomm-brand/:brandId/products/:productId': <BrandStudioPage page="product-editor" />,
    '/ecomm-brand/:brandId/products/:productId/view': <BrandStudioPage page="product-details" />,
    '/ecomm-brand/:brandId/products/:productId/settings': <BrandStudioPage page="product-settings" />,
  },
};

const MODES: readonly PartnerStudioMode[] = ['HOST', 'VENUE', 'ECOMM'];

/**
 * The routes above, each behind its studio's role and its Admin flag, both read
 * from the shared catalogue. No Studio option leaves the app for the Partner app.
 */
export function studioOptionRoutes() {
  return MODES.flatMap((mode) =>
    STUDIO_OPTION_LIST[mode].flatMap(({ path, appFlag }) => {
      if (!path || !appFlag || !Object.hasOwn(STUDIO_OPTION_PAGES, path)) return [];
      const pages = { [path]: STUDIO_OPTION_PAGES[path], ...STUDIO_OPTION_DETAIL_PAGES[path] };
      return Object.entries(pages).map(([route, page]) => (
        <Route key={route} path={route} element={withStudioPage(mode, appFlag, page)} />
      ));
    }),
  );
}
