import { useCallback } from 'react';
import { Link as RouterLink } from 'react-router';
import { Stack } from '@mui/material';
import {
  VenueDetailsPage,
  useConsoleAccess,
  type AdminVenueDetail,
  type VenueDetailsExtraTab,
} from '@duncit/entity-consoles';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { BannerKitPanel, PodBannersPanel, useTranslation } from '@duncit/shell';
import {
  VenueFoodCoupons,
  VenueFoodDashboard,
  VenueFoodMenu,
  VenueFoodOrders,
  type FoodAccountMode,
} from '@duncit/venue-food';
import { VenueRentalDesk } from '@duncit/venue-rentals';
import { AdminVenueLive } from '@duncit/venue-smart/cameras';
import { AdminVenuePlan } from '@duncit/venue-smart/plans';
import { useUserData } from '@duncit/user-context';
import { canRecordVenuePlanPayment } from '@duncit/utils';
import { urlConfigs } from './config/url-configs';

/** The table-id prefix the food desk's tables remember their columns under in this console. */
const SURFACE = 'venues';

/** The Razorpay account guests pay is the owner's own — the console shows whether there is one and never sends it. */
const OWNER_ACCOUNT: FoodAccountMode = { kind: 'status' };

/**
 * Venues → one venue, with the venue's food tools — its Food Menu, and for a
 * venue that serves food its Food Dashboard, order board and coupons: the same
 * tools the owner has in the Partners console and mWeb (@duncit/venue-food).
 * They are tabs of the record, selected through the URL like the record's own.
 * The menu tab is there for every venue, because it is where food is switched
 * on; an editor may also change the GST number on the food invoices there.
 * Plan & usage is the venue's yearly plan: its payment, its POS link, what it
 * used and what its AI cost (@duncit/venue-smart/plans). Above it is how the
 * venue's live camera picture travels: Wi-Fi first, only Wi-Fi, or off.
 * The Rented Items tab is the venue's rental desk (@duncit/venue-rentals).
 * Cancelling an order refunds the guest, which the server keeps to the platform
 * governors (and the owner), so a console editor is not offered the button.
 */
export default function VenueRecordPage() {
  const { t } = useTranslation();
  const { canGovern } = useConsoleAccess();
  const { user } = useUserData();
  const canRecord = canRecordVenuePlanPayment(user?.roles);
  const foodTabs = useCallback(
    (venue: AdminVenueDetail): VenueDetailsExtraTab[] => [
      {
        value: 'plan',
        label: t('venuePlans.console.tab'),
        render: () => (
          <Stack key={venue.id} spacing={2.5}>
            <AdminVenueLive venueId={venue.id} logger={logs.portal.venues} />
            <AdminVenuePlan venueId={venue.id} posOrigin={urlConfigs.partnersAppUrl} canRecord={canRecord} logger={logs.portal.venues} />
          </Stack>
        ),
      },
      {
        value: 'foodMenu',
        label: t('venueFoodOwner.menu.title'),
        render: () => (
          <VenueFoodMenu
            key={venue.id}
            venueId={venue.id}
            surface={SURFACE}
            mode="admin"
            account={OWNER_ACCOUNT}
            logger={logs.portal.venues}
            notApprovedAction={
              <DuncitButton size="small" color="inherit" component={RouterLink} to={`/venues/${venue.id}/edit`}>
                {t('venueFoodOwner.common.editVenue')}
              </DuncitButton>
            }
          />
        ),
      },
      ...(venue.offers_food
        ? [
            {
              value: 'foodDashboard',
              label: t('venueFoodOwner.dashboard.title'),
              render: () => <VenueFoodDashboard key={venue.id} venueId={venue.id} logger={logs.portal.venues} />,
            },
            {
              value: 'foodOrders',
              label: t('venueFoodOwner.orders.title'),
              render: () => (
                <VenueFoodOrders key={venue.id} venueId={venue.id} surface={SURFACE} canRefund={canGovern} />
              ),
            },
            {
              value: 'foodCoupons',
              label: t('venueFoodOwner.coupons.title'),
              render: () => <VenueFoodCoupons key={venue.id} venueId={venue.id} surface={SURFACE} />,
            },
          ]
        : []),
      // Rented items: any venue can list them, so the tab is there for every venue.
      {
        value: 'rentedItems',
        label: t('venueRentals.items.pageTitle'),
        render: () => <VenueRentalDesk key={venue.id} venueId={venue.id} surface={SURFACE} mode="admin" />,
      },
      // What the venue's pod banners are made from, and making them for its next pods.
      {
        value: 'bannerKit',
        label: t('shell.bannerKit.title'),
        render: () => <BannerKitPanel key={venue.id} entity="VENUE" mode="console" id={venue.id} />,
      },
      {
        value: 'banners',
        label: t('shell.podBanners.title'),
        render: () => <PodBannersPanel key={venue.id} filter={{ field: 'venue_id', value: venue.id }} />,
      },
    ],
    [t, canGovern, canRecord],
  );
  return <VenueDetailsPage extraTabs={foodTabs} />;
}
