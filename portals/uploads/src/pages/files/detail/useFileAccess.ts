import { useQuery } from '@apollo/client/react';
import { UPLOADED_FILE_ACCESS, type FileAccessData, type FileDetail } from './queries';

/** A signed link lasts ten minutes; a new one is asked for before it runs out. */
const REFRESH_MS = 8 * 60_000;

/**
 * The address that opens a file: its own when it is public, and a signed one,
 * kept fresh while the drawer is open, when it is private.
 */
export function useFileAccess(file: Pick<FileDetail, 'id' | 'status' | 'url' | 'visibility'>) {
  const needsLink = file.visibility === 'PRIVATE' && file.status === 'ACTIVE';
  const { data, loading, error } = useQuery<FileAccessData, { id: string }>(UPLOADED_FILE_ACCESS, {
    variables: { id: file.id },
    skip: !needsLink,
    fetchPolicy: 'no-cache',
    pollInterval: needsLink ? REFRESH_MS : 0,
  });
  if (!needsLink) return { url: file.url, loading: false, error: null };
  return { url: data?.uploadedFileAccessLink.url ?? null, loading, error: error ?? null };
}
