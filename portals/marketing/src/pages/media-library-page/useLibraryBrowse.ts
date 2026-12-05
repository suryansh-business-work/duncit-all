import { useQuery } from '@apollo/client/react';
import { MEDIA_LIBRARY_BROWSE, type MediaLibraryBrowse } from './queries';

/**
 * One Media Library folder — or the top level when \`folderId\` is null —
 * with the way to it and the folders in it. Shared by the Media Library page
 * and the Reel Studio's Media Library shelf, so both read the same place.
 *
 * Cache first: the folder is in the address, and the router changes the
 * address inside a React transition. With cache-and-network every render that
 * switched between the old and the new folder fetched again, and the two
 * renders kept restarting each other. A folder already read now comes from
 * the cache; the screens re-read it after their own changes by evicting the
 * browse results.
 */
export function useLibraryBrowse(folderId: string | null) {
  const { data, loading, error } = useQuery<{ mediaLibraryBrowse: MediaLibraryBrowse }>(MEDIA_LIBRARY_BROWSE, {
    variables: { folder_id: folderId },
    fetchPolicy: 'cache-first',
  });
  return { browse: data?.mediaLibraryBrowse ?? null, loading, error };
}
