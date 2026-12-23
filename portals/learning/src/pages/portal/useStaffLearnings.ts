import { useQuery } from '@apollo/client/react';
import { LEARNING_PAGE_SIZE, useLearningList, type LearningList } from '@duncit/shell';
import { STAFF_LEARNINGS, type StaffLearning, type StaffLearningsData } from '../../lib/queries';

/**
 * One portal's staff Learnings for the search typed (none = all), a page at a
 * time: the server decides which portals this person may watch.
 */
export function useStaffLearnings(portal: string, search: string): LearningList<StaffLearning> {
  const { data, loading, error, refetch, fetchMore } = useQuery<StaffLearningsData>(STAFF_LEARNINGS, {
    variables: { portal, search: search === '' ? null : search, page: 1, page_size: LEARNING_PAGE_SIZE },
  });
  return useLearningList({
    current: data?.staffLearnings,
    loading,
    error,
    refetch,
    fetchPage: (page) =>
      fetchMore({
        variables: { page },
        updateQuery: (previous, { fetchMoreResult }) => ({
          staffLearnings: { ...fetchMoreResult.staffLearnings, rows: [...previous.staffLearnings.rows, ...fetchMoreResult.staffLearnings.rows] },
        }),
      }),
  });
}
