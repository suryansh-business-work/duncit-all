import type { ComponentType } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Typography } from '@mui/material';
import { UpcomingBookings } from '@duncit/availability-calendar';
import { useProductVisibility } from '@duncit/app-settings';
import {
  STUDIO_PENDING_VALUE,
  emptyVenueOwnerStats,
  formatMoney,
  type StudioEarnings,
  type StudioHomeId,
  type SwitchableVenue,
  type VenueOwnerStats,
} from '@duncit/utils';
import type { InsightWindow } from '@duncit/venue-smart/insights';
import SectionHeader from '../../components/SectionHeader';
import { AIRY } from '../../components/ui-standard';
import { SURFACE_SX } from '../../theme';
import { HOST_DASHBOARD_ME, HOST_DASHBOARD_PODS } from '../../pages/host-dashboard-page/queries';
import { VENUE_OWNER_STATS } from '../../pages/venue-manage-page/queries';
import { useStudioCopy } from '../useStudioCopy';
import KeyNumbers from './KeyNumbers';
import { STUDIO_BRAND_STOCK, STUDIO_CLUB_KPIS, STUDIO_VENUE_EVENTS } from './queries';

export interface HighlightsProps {
  window: InsightWindow;
  earnings: StudioEarnings | null;
  /** Venue Studio's picked venue; null elsewhere and before the list arrives. */
  venue: SwitchableVenue | null;
}

const REFRESH = { fetchPolicy: 'cache-and-network' } as const;
const compact = (amount: number, symbol: string) => formatMoney(amount, { symbol, compact: true });

interface HostMe {
  me: { user_id: string } | null;
  myWallet: { balance: number; currency_symbol: string } | null;
  myHostEarningsSummary: { pending_amount: number; currency_symbol: string } | null;
}

/** The host's pods in the period and still ahead, the payouts being checked, and the wallet. */
function HostHighlights({ earnings }: Readonly<HighlightsProps>) {
  const { data } = useQuery<HostMe>(HOST_DASHBOARD_ME, REFRESH);
  const userId = data?.me?.user_id;
  const pods = useQuery<{ pods: { pod_date_time: string | null }[] }>(HOST_DASHBOARD_PODS, { variables: { host_user_id: userId }, skip: !userId, ...REFRESH });
  const upcoming = pods.data?.pods.filter((pod) => pod.pod_date_time && Date.parse(pod.pod_date_time) > Date.now()).length;
  const summary = data?.myHostEarningsSummary;
  const wallet = data?.myWallet;
  return (
    <KeyNumbers
      items={[
        { testId: 'host-pods', labelKey: 'studioApp.dashboard.host.pods', hintKey: 'studioApp.dashboard.host.podsHint', value: earnings?.pods ?? STUDIO_PENDING_VALUE },
        { testId: 'host-upcoming', labelKey: 'studioApp.dashboard.host.upcoming', hintKey: 'studioApp.dashboard.host.upcomingHint', value: upcoming ?? STUDIO_PENDING_VALUE },
        { testId: 'host-pending', labelKey: 'studioApp.dashboard.host.pending', hintKey: 'studioApp.dashboard.host.pendingHint', value: summary ? compact(summary.pending_amount, summary.currency_symbol) : STUDIO_PENDING_VALUE },
        { testId: 'host-wallet', labelKey: 'studioApp.dashboard.host.wallet', hintKey: 'studioApp.dashboard.host.walletHint', value: wallet ? compact(wallet.balance, wallet.currency_symbol) : STUDIO_PENDING_VALUE },
      ]}
    />
  );
}

/** The admin's clubs over the period: pods, seats booked, how full they were, and new followers. */
function ClubHighlights({ window }: Readonly<HighlightsProps>) {
  const { data } = useQuery(STUDIO_CLUB_KPIS, { variables: { from: window.from, to: window.to }, ...REFRESH });
  const kpis = data?.clubAdminDashboard.kpis;
  return (
    <KeyNumbers
      items={[
        { testId: 'club-pods', labelKey: 'studioApp.dashboard.club.pods', hintKey: 'studioApp.dashboard.club.podsHint', value: kpis?.total_pods ?? STUDIO_PENDING_VALUE },
        { testId: 'club-bookings', labelKey: 'studioApp.dashboard.club.bookings', hintKey: 'studioApp.dashboard.club.bookingsHint', value: kpis?.total_bookings ?? STUDIO_PENDING_VALUE },
        { testId: 'club-fill', labelKey: 'studioApp.dashboard.club.fill', hintKey: 'studioApp.dashboard.club.fillHint', value: kpis ? `${Math.round(kpis.fill_rate * 100)}%` : STUDIO_PENDING_VALUE },
        { testId: 'club-followers', labelKey: 'studioApp.dashboard.club.followers', hintKey: 'studioApp.dashboard.club.followersHint', value: kpis?.new_followers ?? STUDIO_PENDING_VALUE },
      ]}
    />
  );
}

/** The brand's sales over the period and its catalogue now; nothing while products are switched off. */
function BrandHighlights({ earnings }: Readonly<HighlightsProps>) {
  const { visible } = useProductVisibility();
  const { data } = useQuery(STUDIO_BRAND_STOCK, { skip: !visible, ...REFRESH });
  if (!visible) return null;
  const products = data?.availablePodProducts;
  return (
    <KeyNumbers
      items={[
        { testId: 'brand-orders', labelKey: 'studioApp.dashboard.brand.orders', hintKey: 'studioApp.dashboard.brand.ordersHint', value: earnings?.orders ?? STUDIO_PENDING_VALUE },
        { testId: 'brand-items', labelKey: 'studioApp.dashboard.brand.items', hintKey: 'studioApp.dashboard.brand.itemsHint', value: earnings?.items ?? STUDIO_PENDING_VALUE },
        { testId: 'brand-gross', labelKey: 'studioApp.dashboard.brand.gross', hintKey: 'studioApp.dashboard.brand.grossHint', value: earnings?.gross === undefined ? STUDIO_PENDING_VALUE : compact(earnings.gross, earnings.currency) },
        {
          testId: 'brand-stock',
          labelKey: 'studioApp.dashboard.brand.stock',
          hintKey: 'studioApp.dashboard.brand.stockHint',
          value: products ? `${products.filter((product) => product.available_count > 0).length}/${products.length}` : STUDIO_PENDING_VALUE,
        },
      ]}
    />
  );
}

/** The picked venue: a word when it is not live yet, its events, what waits on the owner, what is booked ahead, and the next bookings. */
function VenueFigures({ earnings, venue }: Readonly<{ earnings: StudioEarnings | null; venue: SwitchableVenue }>) {
  const { t } = useStudioCopy();
  const variables = { venue_id: venue.id };
  const { data } = useQuery<{ venueOwnerStats: VenueOwnerStats }>(VENUE_OWNER_STATS, { variables, ...REFRESH });
  const events = useQuery(STUDIO_VENUE_EVENTS, { variables, ...REFRESH }).data?.venuePodsSummary;
  const stats = data?.venueOwnerStats ?? emptyVenueOwnerStats;
  return (
    <>
      <KeyNumbers
        note={
          venue.status === 'APPROVED' ? null : (
            <Box data-testid="venue-not-live" sx={{ ...SURFACE_SX, p: 2, borderRadius: AIRY.radius }}>
              <Typography sx={{ fontSize: 14 }}>{t('studioApp.dashboard.venue.notLive')}</Typography>
            </Box>
          )
        }
        items={[
          { testId: 'venue-events-conducted', labelKey: 'mweb.studioPods.eventsConducted', hintKey: 'mweb.studioPods.eventsConductedHint', value: events?.events_conducted ?? STUDIO_PENDING_VALUE },
          { testId: 'venue-events-upcoming', labelKey: 'mweb.studioPods.bucketUpcoming', hintKey: 'mweb.studioPods.eventsUpcomingHint', value: events?.upcoming ?? STUDIO_PENDING_VALUE },
          { testId: 'venue-events-live', labelKey: 'mweb.studioPods.bucketLive', hintKey: 'mweb.studioPods.eventsLiveHint', value: events?.ongoing ?? STUDIO_PENDING_VALUE },
          { testId: 'venue-requests', labelKey: 'studioApp.dashboard.venue.requests', hintKey: 'studioApp.dashboard.venue.requestsHint', value: stats.pending_requests },
          { testId: 'venue-booked', labelKey: 'studioApp.dashboard.venue.booked', hintKey: 'studioApp.dashboard.venue.bookedHint', value: stats.booked_slots },
          { testId: 'venue-booked-value', labelKey: 'studioApp.dashboard.venue.bookedValue', hintKey: 'studioApp.dashboard.venue.bookedValueHint', value: earnings ? compact(stats.booked_earning, earnings.currency) : STUDIO_PENDING_VALUE },
        ]}
      />
      <Box component="section">
        <SectionHeader testId="studio-bookings-header" title={t('venuePricing.bookings.title')} />
        <Box sx={{ ...SURFACE_SX, mt: 1.5, p: 2, borderRadius: AIRY.radius }}>
          <UpcomingBookings venueId={venue.id} />
        </Box>
      </Box>
    </>
  );
}

function VenueHighlights({ earnings, venue }: Readonly<HighlightsProps>) {
  return venue ? <VenueFigures key={venue.id} earnings={earnings} venue={venue} /> : null;
}

/** Each studio's figures. */
export const HIGHLIGHTS: Readonly<Record<StudioHomeId, ComponentType<HighlightsProps>>> = {
  venue: VenueHighlights,
  host: HostHighlights,
  club: ClubHighlights,
  brand: BrandHighlights,
};
