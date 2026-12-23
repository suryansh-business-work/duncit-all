import { useCallback, useState } from 'react';
import type { ErrorLike } from '@apollo/client';
import { notifyError } from '@duncit/dialogs';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '../i18n/useTranslation';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';
import type { LearningList, LearningVideo, LearningVideoPage } from './types';

const NO_ROWS: never[] = [];

export interface LearningListSource<T extends LearningVideo> {
  /** The pages fetched so far, merged — the list query's answer under its root field. */
  current: LearningVideoPage<T> | undefined;
  /** Apollo's `loading`: the list shows its skeleton only until a first answer is there. */
  loading: boolean;
  error?: ErrorLike;
  refetch: () => Promise<unknown>;
  /** Asks for page `page` and adds its rows under the ones already there (Apollo's `fetchMore` + `updateQuery`). */
  fetchPage: (page: number) => Promise<unknown>;
}

/**
 * A list of Learnings as the player reads it, from the console's own list
 * query: its retry, and "Show more", which asks for the next page and says so
 * when that fails while the rows already there stay.
 */
export function useLearningList<T extends LearningVideo>({ current, loading, error, refetch, fetchPage }: LearningListSource<T>): LearningList<T> {
  const { t } = useTranslation();
  const [loadingMore, setLoadingMore] = useState(false);
  const page = current?.page ?? 1;

  const loadMore = useCallback(() => {
    setLoadingMore(true);
    fetchPage(page + 1)
      .catch((failure: unknown) => {
        LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'loadMore', { message: messageOf(failure) });
        notifyError(t('mweb.tutorials.loadFailed'));
      })
      .finally(() => setLoadingMore(false));
  }, [fetchPage, page, t]);

  return {
    rows: current?.rows ?? NO_ROWS,
    loading: loading && !current,
    error,
    retry: () => fireAndForget(refetch(), LEARNING_LOGGER, LEARNING_LOG_PAGE, 'retry'),
    hasMore: current?.has_more ?? false,
    loadingMore,
    loadMore,
  };
}
