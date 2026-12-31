import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import {
  studioEarningsOfBrand,
  studioEarningsOfSection,
  type StudioEarnings,
  type StudioHomeId,
} from '@duncit/utils';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import { graphqlRequest } from '@/services/graphql.client';

import type { DashboardWindow } from '@/components/dashboard-period/dashboardPeriod';
import { StudioBrandEarningsDocument, StudioEarningsDocument } from './queries';

/** Asks the server for one studio's earnings over the window. */
async function loadEarnings(
  studio: StudioHomeId,
  window: DashboardWindow,
  venueId: string | null,
): Promise<StudioEarnings> {
  const range = { from: window.from, to: window.to };
  if (studio === 'brand') {
    const data = await graphqlRequest(StudioBrandEarningsDocument, range, { auth: true });
    return studioEarningsOfBrand(
      data.publicFinanceSettings.currency_symbol,
      data.partnerEcommStats,
    );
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
  return studioEarningsOfSection(
    data.publicFinanceSettings.currency_symbol,
    data.partnerDashboard[studio],
  );
}

/**
 * A studio's earnings over the dashboard's period, re-asked when the period
 * or (in Venue Studio) the picked venue changes, and on pull-to-refresh.
 * Venue Studio waits for a venue: its figures are always one venue's.
 */
export function useStudioEarnings(
  studio: StudioHomeId,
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
