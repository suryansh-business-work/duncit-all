import { useQuery } from '@apollo/client/react';
import { fireAndForget } from '@duncit/logs';
import { LEARNING_PORTAL_LOGGER } from '../../lib/learning';
import { LEARNING_COLLEAGUES } from '../../lib/queries';
import type { LearningColleaguePage, LearningColleaguesData } from '../../lib/types';

/** People shown per page; the server caps it at 50. */
export const COLLEAGUES_PAGE_SIZE = 10;

/** False while nobody has finished anything: a ranking of equal zeros says nothing, so none is shown. */
export const hasRanking = (page: LearningColleaguePage): boolean => page.average_percent_complete > 0 || page.rows.some((row) => row.percent_complete > 0);

export interface ColleaguesState {
  page: LearningColleaguePage | undefined;
  /** Nothing to show yet (first load). */
  loading: boolean;
  /** A page is on its way while the last one stays on screen. */
  refreshing: boolean;
  error: boolean;
  retry: () => void;
}

/**
 * The colleagues comparison for one console (or all the person may watch when
 * `portal` is null): a page of ranked people plus the team's average. The
 * previous page stays on screen while the next one loads.
 */
export function useColleagues(portal: string | null, search: string, page: number): ColleaguesState {
  const { data, previousData, loading, error, refetch } = useQuery<LearningColleaguesData>(LEARNING_COLLEAGUES, {
    variables: { portal, days: null, search: search === '' ? null : search, page, page_size: COLLEAGUES_PAGE_SIZE },
    notifyOnNetworkStatusChange: true,
  });
  const shown = (data ?? previousData)?.learningColleagues;
  return {
    page: shown,
    loading: loading && !shown,
    refreshing: loading && Boolean(shown),
    error: Boolean(error) && !data,
    retry: () => fireAndForget(refetch(), LEARNING_PORTAL_LOGGER, 'LearningColleagues', 'retry'),
  };
}
