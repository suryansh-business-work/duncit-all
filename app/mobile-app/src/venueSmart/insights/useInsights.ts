import { useCallback, useEffect, useMemo } from 'react';
import { fromZonedTime } from 'date-fns-tz';

import type {
  VenueSmartFloorStatsQuery,
  VenueSmartFootfallQuery,
  VenueSmartSalesReportQuery,
} from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { graphqlRequest } from '@/services/graphql.client';
import {
  dashboardWindow,
  type DashboardPeriodChoice,
  type DashboardWindow,
} from '@/components/dashboard-period/dashboardPeriod';

import { useVenueSmartLoad } from '../devices/useVenueSmartLoad';
import {
  VenueSmartFloorStatsDocument,
  VenueSmartFootfallDocument,
  VenueSmartSalesReportDocument,
} from './queries';

export type Footfall = VenueSmartFootfallQuery['venueFootfall'];
export type FloorStats = VenueSmartFloorStatsQuery['venueFloorStats'];
export type SalesReport = VenueSmartSalesReportQuery['venueSalesReport'];

/**
 * The instants a period covers, read in the business time zone like the
 * dashboard does: rebuilt when the period, the zone or the day changes.
 */
export function useInsightWindow(choice: DashboardPeriodChoice) {
  const { timeZone, ...fmt } = useDateFormat();
  const today = fmt.dayKey(fmt.now());
  const window = useMemo(
    () => dashboardWindow(choice, fromZonedTime(`${today}T12:00:00`, timeZone), timeZone),
    [choice, timeZone, today],
  );
  return { window, timeZone };
}

/** Footfall over the window, while `enabled` (its feature on and the range one the server reads). */
export function useFootfall(
  venueId: string,
  window: DashboardWindow,
  timeZone: string,
  enabled: boolean,
) {
  const fetcher = useCallback(
    async () =>
      (
        await graphqlRequest(
          VenueSmartFootfallDocument,
          { venue_id: venueId, from: window.from, to: window.to, tz: timeZone },
          { auth: true },
        )
      ).venueFootfall,
    [venueId, window, timeZone],
  );
  return useVenueSmartLoad<Footfall>(enabled ? fetcher : null, 'loadFootfall');
}

/** Sales over the window's days, while `enabled` (a range the server reads). */
export function useSales(
  venueId: string,
  window: DashboardWindow,
  timeZone: string,
  enabled: boolean,
) {
  const fetcher = useCallback(
    async () =>
      (
        await graphqlRequest(
          VenueSmartSalesReportDocument,
          { venue_id: venueId, from: window.days.from, to: window.days.to, tz: timeZone },
          { auth: true },
        )
      ).venueSalesReport,
    [venueId, window, timeZone],
  );
  return useVenueSmartLoad<SalesReport>(enabled ? fetcher : null, 'loadSales');
}

/** Table use over the window, while `enabled`. */
export function useFloorStats(venueId: string, window: DashboardWindow, enabled: boolean) {
  const fetcher = useCallback(
    async () =>
      (
        await graphqlRequest(
          VenueSmartFloorStatsDocument,
          { venue_id: venueId, from: window.from, to: window.to },
          { auth: true },
        )
      ).venueFloorStats,
    [venueId, window],
  );
  return useVenueSmartLoad<FloorStats>(enabled ? fetcher : null, 'loadFloorStats');
}

/** Runs `reload` every `everyMs` while mounted — the live card's refresh. */
export function useEvery(reload: () => void, everyMs: number) {
  useEffect(() => {
    const timer = setInterval(reload, everyMs);
    return () => clearInterval(timer);
  }, [reload, everyMs]);
}
