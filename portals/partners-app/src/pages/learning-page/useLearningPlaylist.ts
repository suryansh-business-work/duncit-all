import { useCallback, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '../../i18n';
import { LEARNING_LOGGER, messageOf } from './learning';
import { LEARNING_PAGE_SIZE, PARTNER_LEARNINGS, type PartnerLearning, type PartnerLearningsData } from './queries';

const NO_ROWS: PartnerLearning[] = [];

/**
 * One studio's Learnings, in Support's order: the first page through Apollo,
 * each later page added to it by `loadMore`.
 */
export function useLearningPlaylist(app: string) {
  const { t } = useTranslation();
  const { data, loading, error, refetch, fetchMore } = useQuery<PartnerLearningsData>(PARTNER_LEARNINGS, {
    variables: { app, page: 1, page_size: LEARNING_PAGE_SIZE },
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const page = data?.tutorials.page ?? 1;

  const loadMore = useCallback(() => {
    setLoadingMore(true);
    fetchMore({
      variables: { page: page + 1 },
      updateQuery: (previous, { fetchMoreResult }) => ({
        tutorials: { ...fetchMoreResult.tutorials, rows: [...previous.tutorials.rows, ...fetchMoreResult.tutorials.rows] },
      }),
    })
      .catch((failure: unknown) => {
        LEARNING_LOGGER.warn('LearningPage', 'loadMore', { message: messageOf(failure) });
        notifyError(t('mweb.tutorials.loadFailed'));
      })
      .finally(() => setLoadingMore(false));
  }, [fetchMore, page, t]);

  return {
    rows: data?.tutorials.rows ?? NO_ROWS,
    loading: loading && !data,
    error,
    retry: () => fireAndForget(refetch(), LEARNING_LOGGER, 'LearningPage', 'retry'),
    hasMore: data?.tutorials.has_more ?? false,
    loadingMore,
    loadMore,
  };
}
