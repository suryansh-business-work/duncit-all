import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import { graphqlRequest } from '@/services/graphql.client';
import type { StudioAppId } from '@/studio/variant/studioVariants';

import type { DashboardWindow } from '@/components/dashboard-period/dashboardPeriod';
import { StudioBrandEarningsDocument, StudioEarningsDocument } from './queries';

/** One bar of the earnings chart: a week or a month, from the server. */
export interface EarningBar {
  start: string;
  unit: 'WEEK' | 'MONTH';
  earning: number;
  /** Pods in the bar (host, club), or events conducted (venue); 0 on the brand chart. */
  pods: number;
  /** Orders placed in the bar (brand); 0 on the pod charts. */
  orders: number;
}

/** What a studio earned over a period, in one shape for every app. */
export interface StudioEarnings {
  currency: string;
  total: number;
  bars: readonly EarningBar[];
  /** Pods in the period (host, club), or events conducted in it (venue). */
  pods?: number;
  /** Brand sales: orders, items and what shoppers paid. */
  orders?: number;
  items?: number;
  gross?: number;
}

/** The studios whose earnings the dashboard shows; Gig Jobs has none. */
export type EarningStudio = Exclude<StudioAppId, 'gig'>;

type ServerBar = Omit<EarningBar, 'pods' | 'orders'> & { pods?: number; orders?: number };
type Section = { total_earning: number; number_of_pods: number; trend: readonly ServerBar[] };

/** A server bar with the figure the query did not ask for read as 0. */
const toBar = (bar: ServerBar): EarningBar => ({
  ...bar,
  pods: bar.pods ?? 0,
  orders: bar.orders ?? 0,
});

const fromSection = (currency: string, section: Section | null | undefined): StudioEarnings => ({
  currency,
  total: section?.total_earning ?? 0,
  bars: (section?.trend ?? []).map(toBar),
  pods: section?.number_of_pods ?? 0,
});

/** Asks the server for one studio's earnings over the window. */
async function loadEarnings(
  studio: EarningStudio,
  window: DashboardWindow,
  venueId: string | null,
): Promise<StudioEarnings> {
  const range = { from: window.from, to: window.to };
  if (studio === 'brand') {
    const data = await graphqlRequest(StudioBrandEarningsDocument, range, { auth: true });
    const stats = data.partnerEcommStats;
    return {
      currency: data.publicFinanceSettings.currency_symbol,
      total: stats.net_earnings,
      bars: stats.trend.map(toBar),
      orders: stats.total_orders,
      items: stats.total_items_sold,
      gross: stats.gross_revenue,
    };
  }
  const data = await graphqlRequest(
    StudioEarningsDocument,
    {
      ...range,
      venue_id: studio === 'venue' ? venueId : null,
      venue: studio === 'venue',
      host: studio === 'host',
      club: studio === 'club',
    },
    { auth: true },
  );
  return fromSection(data.publicFinanceSettings.currency_symbol, data.partnerDashboard[studio]);
}

/**
 * A studio's earnings over the dashboard's period, re-asked when the period
 * or (in Venue Studio) the picked venue changes, and on pull-to-refresh.
 * Venue Studio waits for a venue: its figures are always one venue's.
 */
export function useStudioEarnings(
  studio: EarningStudio,
  window: DashboardWindow,
  venueId: string | null,
) {
  const [earnings, setEarnings] = useState<StudioEarnings | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const waiting = studio === 'venue' && !venueId;

  useEffect(() => {
    if (waiting) return undefined;
    let active = true;
    setEarnings(null);
    setFailed(false);
    loadEarnings(studio, window, venueId)
      .then((next) => active && setEarnings(next))
      .catch((error: unknown) => {
        logs.mobileApp.warn('studio-dashboard', 'loadEarnings', { error, studio });
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [studio, window, venueId, waiting, attempt]);

  useRefreshRegistration(retry);

  return { earnings, failed, retry };
}
