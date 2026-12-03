import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { TableFilterOp, TableSortDir } from '@/generated/graphql/graphql';
import { BannerPodsDocument } from '@/graphql/banner-kit';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

export type BannerPod = ResultOf<typeof BannerPodsDocument>['podsTable']['rows'][number];

/** How many of the partner's next pods are offered at once (the Partner app's). */
const PAGE_SIZE = 25;

/** The `podsTable` filter naming the partner's pods: a venue's, or a host's account id. */
export interface BannerPodsFilter {
  field: 'venue_id' | 'host_user_id';
  value: string;
}

/**
 * A partner's upcoming pods, soonest first — the ones worth a banner. Waits
 * (stays loading) until the filter has a value, as the Partner app's query skips.
 */
export function useBannerPods(filter: BannerPodsFilter) {
  const [pods, setPods] = useState<BannerPod[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { field, value } = filter;

  const load = useCallback(async () => {
    const data = await graphqlRequest(
      BannerPodsDocument,
      {
        query: {
          page: 1,
          page_size: PAGE_SIZE,
          sort_by: 'pod_date_time',
          sort_dir: TableSortDir.Asc,
          filters: [{ field, op: TableFilterOp.Eq, value }],
        },
      },
      { auth: true },
    );
    setPods(data.podsTable.rows);
    setError(null);
  }, [field, value]);

  const { isLoading, refetch } = useReloadableQuery(load, {
    enabled: !!value,
    onError: (e) => setError(toErrorMessage(e)),
  });

  return { pods, isLoading, error, refetch };
}
