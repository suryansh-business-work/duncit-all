import { Route } from 'react-router';
import { STUDIO_OPTION_LIST, type PartnerStudioMode, type StudioOptionItem } from '@duncit/utils';
import { PartnerRedirect } from './routeGuards';
import { withStudioPage } from './StudioPageGate';

/**
 * Studio options the catalogue already gives an mWeb path to, whose mWeb page
 * is not built yet: until it is, the path opens the option's Partner app page —
 * what the option did before it had a path — behind the same role and Admin
 * flag gate as a built page, instead of landing on Not Found. Delete a path
 * from here in the same change that gives it a real page.
 */
export const PARTNER_APP_STUDIO_PATHS: Readonly<Record<string, PartnerStudioMode>> = {
  '/host/event-requests': 'HOST',
  '/host/banner-kit': 'HOST',
  '/host/banners': 'HOST',
  '/venues/type-capacity': 'VENUE',
  '/venues/amenities': 'VENUE',
  '/venues/leaves': 'VENUE',
  '/venues/banner-kit': 'VENUE',
  '/venues/banners': 'VENUE',
  '/products/brands': 'ECOMM',
  '/products/integrations': 'ECOMM',
  '/products/returns': 'ECOMM',
  '/products/deletion-refunds': 'ECOMM',
};

/** The routes above, each reading its Partner app path and Admin flag from the shared catalogue. */
export function partnerAppStudioRoutes() {
  return STUDIO_OPTION_LIST.HOST.concat(STUDIO_OPTION_LIST.VENUE, STUDIO_OPTION_LIST.ECOMM)
    .filter((option): option is StudioOptionItem & { path: string; appFlag: string } =>
      Boolean(option.path && option.appFlag && Object.hasOwn(PARTNER_APP_STUDIO_PATHS, option.path)),
    )
    .map((option) => (
      <Route
        key={option.path}
        path={option.path}
        element={withStudioPage(PARTNER_APP_STUDIO_PATHS[option.path], option.appFlag, <PartnerRedirect path={option.portal} />)}
      />
    ));
}
