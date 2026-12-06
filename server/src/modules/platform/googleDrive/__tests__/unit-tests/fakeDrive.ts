/**
 * A small in-memory Google Drive for the walk tests: folders hold children,
 * `files.list` answers `'<id>' in parents` pages of `pageSize` with a real
 * nextPageToken, and the kind filter is honoured — so a test can prove that
 * every page of every nested folder is read, not just the first.
 */
import type { RawDriveFile } from '../../googleDrive.files';

const FOLDER_MIME = 'application/vnd.google-apps.folder';

export interface FakeDrive {
  tree: Map<string, RawDriveFile[]>;
  /** Every `files.list` request made, in order. */
  requests: Record<string, string>[];
  answer: (path: string, request: { query?: Record<string, string> }) => Promise<unknown>;
}

export const folderNode = (id: string, name = id): RawDriveFile => ({ id, name, mimeType: FOLDER_MIME });
export const fileNode = (id: string, mimeType = 'video/mp4', size = 10, md5 = ''): RawDriveFile => ({ id, name: `${id}.bin`, mimeType, size: String(size), md5Checksum: md5 });

/** Children matching the kind filter in the query: folders always pass, so the walk can go deeper. */
function filtered(children: RawDriveFile[], q: string): RawDriveFile[] {
  const want = /mimeType contains '(\w+)\/'/.exec(q)?.[1];
  if (!want) return children;
  return children.filter((child) => child.mimeType === FOLDER_MIME || child.mimeType?.startsWith(`${want}/`));
}

export function fakeDrive(tree: Record<string, RawDriveFile[]>): FakeDrive {
  const map = new Map(Object.entries(tree));
  const requests: Record<string, string>[] = [];
  return {
    tree: map,
    requests,
    answer: async (_path, request) => {
      const query = request.query ?? {};
      requests.push(query);
      const parent = /'([\w-]+)' in parents/.exec(query.q ?? '')?.[1] ?? '';
      const all = filtered(map.get(parent) ?? [], query.q ?? '');
      const size = Number(query.pageSize);
      const start = Number(query.pageToken ?? 0);
      const files = all.slice(start, start + size);
      const next = start + size < all.length ? String(start + size) : undefined;
      return { files, nextPageToken: next };
    },
  };
}
