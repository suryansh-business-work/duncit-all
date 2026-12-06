import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { GOOGLE_DRIVE_SEARCH, type DriveListing, type DriveSearchInput } from '../queries';

type Result = { googleDriveSearch: DriveListing };

/**
 * One Drive listing, a page at a time: the first page is read when the input
 * changes, and loadMore follows next_page_token and adds the next page below,
 * so a folder of thousands of files is never read in one go.
 */
export function useDriveListing(input: DriveSearchInput) {
  const query = useQuery<Result>(GOOGLE_DRIVE_SEARCH, { variables: { input }, fetchPolicy: 'cache-and-network', notifyOnNetworkStatusChange: true });
  const [loadingMore, setLoadingMore] = useState(false);
  const listing = query.data?.googleDriveSearch ?? null;
  const nextToken = listing?.next_page_token ?? '';

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      await query.fetchMore({
        variables: { input: { ...input, page_token: nextToken } },
        updateQuery: (previous, { fetchMoreResult }) => ({
          googleDriveSearch: {
            ...fetchMoreResult.googleDriveSearch,
            files: [...previous.googleDriveSearch.files, ...fetchMoreResult.googleDriveSearch.files],
          },
        }),
      });
    } catch (error) {
      notify(parseApiError(error), 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  return { listing, loading: query.loading && !listing, error: query.error, hasMore: nextToken !== '', loadMore, loadingMore };
}
