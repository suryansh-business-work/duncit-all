import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import { graphqlRequest } from '@/services/graphql.client';

import { StudioClubKpisDocument } from '../earnings/queries';
import type { DashboardWindow } from '@/components/dashboard-period/dashboardPeriod';

export type ClubKpis = ResultOf<typeof StudioClubKpisDocument>['clubAdminDashboard']['kpis'];

/** The admin's clubs over the dashboard's period; null until (or unless) they arrive. */
export function useClubKpis(window: DashboardWindow) {
  const [kpis, setKpis] = useState<ClubKpis | null>(null);
  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setKpis(null);
    graphqlRequest(StudioClubKpisDocument, { from: window.from, to: window.to }, { auth: true })
      .then((data) => active && setKpis(data.clubAdminDashboard.kpis))
      .catch((error: unknown) =>
        logs.mobileApp.warn('studio-dashboard', 'loadClubKpis', { error }),
      );
    return () => {
      active = false;
    };
  }, [window, attempt]);

  useRefreshRegistration(refetch);

  return kpis;
}
