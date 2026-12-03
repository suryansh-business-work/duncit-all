import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { DEFAULT_BRAND_ANALYTICS_WINDOW, type BrandAnalyticsWindow } from '@duncit/utils';

import { BrandAnalyticsDocument } from '@/graphql/brand-console';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

export type BrandAnalytics = ResultOf<typeof BrandAnalyticsDocument>['brandAnalytics'];

/**
 * A brand's sales over the last 7, 30 or 90 days — the same `brandAnalytics`
 * the Partner app's BrandAnalyticsPanel reads. The server scopes the brand to
 * its owner and does every sum, so nothing here calculates.
 */
export function useBrandAnalytics(brandId: string) {
  const { t } = useTranslation();
  const [days, setDays] = useState<BrandAnalyticsWindow>(DEFAULT_BRAND_ANALYTICS_WINDOW);
  const [analytics, setAnalytics] = useState<BrandAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await graphqlRequest(BrandAnalyticsDocument, { brandId, days }, { auth: true });
    setAnalytics(data.brandAnalytics);
    setError(null);
  }, [brandId, days]);
  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (err) => setError(toErrorMessage(err, t('shell.brandConsole.analyticsLoadFailed'))),
  });

  return {
    days,
    setDays,
    analytics,
    error,
    isLoading,
    // A failed retry lands in `error` through onError; this only hands the promise off.
    retry: () => fireAndForget(refetch()),
  };
}
