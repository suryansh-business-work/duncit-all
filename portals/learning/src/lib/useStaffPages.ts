import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentNode } from 'graphql';
import { useQuery } from '@apollo/client/react';
import { fireAndForget } from '@duncit/logs';
import { errorCodeOf, LEARNING_PORTAL_LOGGER } from './learning';

/** Learnings per request: the server's largest page. */
export const STAFF_PAGE_SIZE = 100;

interface StaffPagesData<Row> {
  staffLearnings: { rows: Row[]; page: number; has_more: boolean };
}

export interface StaffPages<Row> {
  rows: readonly Row[];
  /** True only until the first page arrives. */
  loading: boolean;
  /** The server refused the list: this person has no training for it. */
  forbidden: boolean;
  /** The first page could not be loaded. */
  error: boolean;
  /** A later page could not be loaded: the rows already there stay. */
  pagesFailed: boolean;
  /** More pages are still coming in. */
  loadingMore: boolean;
  retry: () => void;
}

const NO_ROWS: never[] = [];

/**
 * One `staffLearnings` query, every page of it: the first page is asked for,
 * then the next ones one after another until the server says there are no more,
 * so a playlist is never cut off half way.
 */
export function useStaffPages<Row>(query: DocumentNode, variables: Record<string, unknown>, options: Readonly<{ skip?: boolean }> = {}): StaffPages<Row> {
  const { data, loading, error, refetch, fetchMore } = useQuery<StaffPagesData<Row>>(query, {
    variables: { ...variables, page: 1, page_size: STAFF_PAGE_SIZE },
    skip: options.skip ?? false,
  });
  const [pagesFailed, setPagesFailed] = useState(false);
  const requested = useRef(0);
  const current = data?.staffLearnings;
  const nextPage = current?.has_more ? current.page + 1 : 0;

  useEffect(() => {
    if (!nextPage) {
      // Everything is in: a refresh that starts again from page 1 asks for the rest again.
      requested.current = 0;
      return;
    }
    if (pagesFailed || requested.current === nextPage) return;
    requested.current = nextPage;
    fetchMore({
      variables: { page: nextPage },
      updateQuery: (previous, { fetchMoreResult }) => ({
        staffLearnings: { ...fetchMoreResult.staffLearnings, rows: [...previous.staffLearnings.rows, ...fetchMoreResult.staffLearnings.rows] },
      }),
    }).catch((reason: unknown) => {
      requested.current = 0;
      LEARNING_PORTAL_LOGGER.warn('LearningPages', 'nextPage', { message: reason instanceof Error ? reason.message : String(reason) });
      setPagesFailed(true);
    });
  }, [nextPage, pagesFailed, fetchMore]);

  const retry = useCallback(() => {
    setPagesFailed(false);
    if (!current) fireAndForget(refetch(), LEARNING_PORTAL_LOGGER, 'LearningPages', 'retry');
  }, [current, refetch]);

  return {
    rows: current?.rows ?? NO_ROWS,
    loading: loading && !current,
    forbidden: !current && errorCodeOf(error) === 'FORBIDDEN',
    error: Boolean(error) && !current,
    pagesFailed,
    loadingMore: nextPage > 0 && !pagesFailed,
    retry,
  };
}
