import { useCallback } from 'react';
import { anyVenueCameraOn, VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueCameraStatus, type VenueSmartHomeQuery } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

import { useReloadOnReturn } from '../tables/useFloorQuery';
import { useVenueSmartLoad } from '../devices/useVenueSmartLoad';
import { useEvery } from '../insights/useInsights';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { VenueSmartHomeDocument } from './queries';

/** How often the home asks again while it is open. */
export const HOME_REFRESH_MS = 60_000;

export type TodaySales = NonNullable<VenueSmartHomeQuery['venueTodaySummary']>;

/** What the home shows, ready to draw; a part whose feature is off is null. */
export interface VenueSmartHomeView {
  sales: TodaySales | null;
  /** Orders the kitchen or the counter still has to finish: new, being made or ready to serve. */
  ordersWaiting: number;
  tablesToClean: number;
  cameras: { online: number; total: number } | null;
}

/** The answer as the home draws it. */
export function homeView(data: VenueSmartHomeQuery): VenueSmartHomeView {
  const counts = data.venueOrdersBoard?.counts;
  const sources = data.venueCameraSources?.sources ?? [];
  return {
    sales: data.venueTodaySummary ?? null,
    ordersWaiting: counts ? counts.active + counts.ready : 0,
    tablesToClean: data.venueTables?.counts.cleaning ?? 0,
    cameras:
      sources.length > 0
        ? {
            online: sources.filter((camera) => camera.status === VenueCameraStatus.Online).length,
            total: sources.length,
          }
        : null,
  };
}

/** The picked venue's home figures: read once, every minute after that, and on the way back home. */
export function useVenueSmartHome(venueId: string) {
  const isOn = useVenueSmartFlags();
  const sales = isOn(VENUE_SMART_FLAGS.REPORTS);
  const orders = isOn(VENUE_SMART_FLAGS.KITCHEN_ORDERS);
  const tables = isOn(VENUE_SMART_FLAGS.TABLES);
  const cameras = anyVenueCameraOn(isOn);
  const fetcher = useCallback(
    async () =>
      homeView(
        await graphqlRequest(
          VenueSmartHomeDocument,
          { venue_id: venueId, sales, orders, tables, cameras },
          { auth: true },
        ),
      ),
    [venueId, sales, orders, tables, cameras],
  );
  const home = useVenueSmartLoad<VenueSmartHomeView>(
    sales || orders || tables || cameras ? fetcher : null,
    'loadHome',
  );
  useEvery(home.retry, HOME_REFRESH_MS);
  useReloadOnReturn(home.retry);
  return home;
}
