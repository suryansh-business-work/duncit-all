import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { partnerPortalUrl } from '@duncit/onboarding';
import { STUDIO_OPTION_LIST } from '@duncit/utils';
import {
  FOOD_OWNER_VENUES,
  VenueFoodCoupons,
  VenueFoodDashboard,
  VenueFoodMenu,
  VenueFoodOrders,
  VenueKitchenScreens,
  type FoodAccountMode,
} from '@duncit/venue-food';
import { STUDIO_OPTION_ICON } from '../../components/app-header/profile-drawer/studioOptionIcons';
import { profileIcon } from '../../components/app-header/profile-drawer/profileIcons';
import { useSelectedVenue } from '../../hooks/useSelectedVenue';
import { useTranslation } from '../../i18n/useTranslation';
import VenuePageFrame from '../venue-manage-page/VenuePageFrame';
import PinnedActionPage from '../../components/PinnedActionPage';
import AddRazorpayAccount from './AddRazorpayAccount';
import { RISE_IN_SX } from '../../components/motion/riseChildren';

/** The food desk options this page draws — their catalogue keys. */
export type VenueFoodTool = 'food-dashboard' | 'food-menu' | 'food-settings' | 'food-orders' | 'food-coupons';

/** The table-id prefix the food desk's tables remember their columns under on mWeb. */
const SURFACE = 'mweb';

/** The owner picks a saved Razorpay account, or adds one, without leaving the page. */
const MWEB_ACCOUNT: FoodAccountMode = {
  kind: 'picker',
  addAccount: (select) => <AddRazorpayAccount select={select} />,
};

/** The way to Food Settings, where food is switched on and, before approval, the dishes are set up. */
function FoodSettingsLink() {
  const { t } = useTranslation();
  return (
    <DuncitButton size="small" color="inherit" component={RouterLink} to="/venues/food-settings" data-testid="venue-food-menu-open-settings">
      {t('venueFoodOwner.menu.openFoodSettings')}
    </DuncitButton>
  );
}

interface ToolEntry {
  /** What the venue misses while food is off; absent for the menu and the settings, which say it themselves. */
  noFoodKey?: string;
  render: (venueId: string) => ReactNode;
}

const TOOLS: Readonly<Record<VenueFoodTool, ToolEntry>> = {
  'food-dashboard': {
    noFoodKey: 'venueFoodOwner.dashboard.noFood',
    render: (venueId) => <VenueFoodDashboard venueId={venueId} logger={logs.mWeb} />,
  },
  'food-menu': {
    render: (venueId) => (
      <VenueFoodMenu
        venueId={venueId}
        surface={SURFACE}
        mode="owner"
        part="menu"
        account={MWEB_ACCOUNT}
        uploadSurface="MWEB"
        logger={logs.mWeb}
        notApprovedAction={<FoodSettingsLink />}
        settingsAction={<FoodSettingsLink />}
      />
    ),
  },
  'food-settings': {
    render: (venueId) => (
      <VenueFoodMenu
        venueId={venueId}
        surface={SURFACE}
        mode="owner"
        part="settings"
        sectionRows
        account={MWEB_ACCOUNT}
        uploadSurface="MWEB"
        logger={logs.mWeb}
      />
    ),
  },
  'food-orders': {
    noFoodKey: 'venueFoodOwner.orders.noFood',
    // The staff screens live on the Partner console — mWeb hands out their links there.
    render: (venueId) => (
      <Stack spacing={2.5}>
        <VenueFoodOrders venueId={venueId} surface={SURFACE} />
        <VenueKitchenScreens venueId={venueId} screenUrl={partnerPortalUrl} />
      </Stack>
    ),
  },
  'food-coupons': {
    noFoodKey: 'venueFoodOwner.coupons.noFood',
    render: (venueId) => <VenueFoodCoupons venueId={venueId} surface={SURFACE} />,
  },
};

/**
 * Venue Options → Food Dashboard / Food Menu / Food Settings / Food Orders /
 * Food Coupons for the selected venue — the same tools the Partners console and
 * the Venues console mount (@duncit/venue-food). A venue that serves no food has
 * nothing on the dashboard, orders or coupons; it gets the way to Food Settings,
 * which switches food on.
 */
export default function VenueFoodPage({ tool }: Readonly<{ tool: VenueFoodTool }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(FOOD_OWNER_VENUES, { fetchPolicy: 'cache-and-network' });
  const venues = data?.myVenues ?? [];
  const { venue, selectVenue } = useSelectedVenue(venues);
  const option = STUDIO_OPTION_LIST.VENUE.find((item) => item.key === tool);
  const { noFoodKey, render } = TOOLS[tool];

  return (
    <PinnedActionPage>
      <VenuePageFrame
        icon={option ? profileIcon(STUDIO_OPTION_ICON[option.icon]) : null}
        title={option ? t(option.labelKey) : ''}
        venues={venues}
        venue={venue}
        onSelect={selectVenue}
        loading={loading && !data}
        error={error}
        noVenuesMessage={t('mweb.studioOptions.noVenuesYet')}
      >
        {venue && (venue.offers_food || !noFoodKey) ? (
          <Box key={venue.id} data-testid={`venue-${tool}`} sx={RISE_IN_SX}>
            {render(venue.id)}
          </Box>
        ) : (
          <Alert severity="info" data-testid={`venue-${tool}-no-food`} action={<FoodSettingsLink />}>
            {noFoodKey ? t(noFoodKey) : null}
          </Alert>
        )}
      </VenuePageFrame>
    </PinnedActionPage>
  );
}
