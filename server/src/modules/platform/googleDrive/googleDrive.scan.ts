import { FOLDER_MIME, driveRequest } from './googleDrive.client';
import { KIND_CLAUSES, type RawDriveFile, type SearchableKind } from './googleDrive.files';

/**
 * Walking Drive. Google has no "everything under this folder" query, so a
 * folder tree is read folder by folder, breadth first, with every page of
 * every folder followed — nothing past page one is ever dropped silently.
 * Every walk is bounded (files, folders, pages) and says when it stopped
 * early, so one huge Drive cannot hold a request open for minutes.
 */

/** Drive's own ceiling for one page. */
const LIST_PAGE = 1000;
/** Folders read at the same time while walking a tree. */
const PARALLEL = 6;

export interface ScanLimits {
  maxFiles: number;
  maxFolders: number;
}

export interface ScannedFile {
  raw: RawDriveFile;
  /** Folder names from the walked folder down to the file's folder, joined with " / "; '' at the top. */
  path: string;
  depth: number;
}

export interface ScanResult {
  files: ScannedFile[];
  folders_scanned: number;
  /** True when a limit stopped the walk before everything was read. */
  truncated: boolean;
  /** True when Drive itself said a search could not cover everything. */
  incomplete: boolean;
}

interface ListPage {
  files?: RawDriveFile[];
  nextPageToken?: string;
  incompleteSearch?: boolean;
}

/** One page of a folder's direct children, folders always included so the walk can go deeper. */
export function childrenPage(folderId: string, fields: string, kind: SearchableKind | null | undefined, pageToken: string, pageSize = LIST_PAGE): Promise<ListPage> {
  const filter = kind && kind !== 'FOLDER' ? ` and (mimeType = '${FOLDER_MIME}' or ${KIND_CLAUSES[kind]})` : '';
  const query: Record<string, string> = {
    q: `'${folderId}' in parents and trashed = false${filter}`,
    fields: `nextPageToken,files(${fields})`,
    pageSize: String(pageSize),
    orderBy: 'folder,name_natural',
    includeItemsFromAllDrives: 'true',
  };
  if (pageToken) query.pageToken = pageToken;
  return driveRequest<ListPage>('/files', { query, what: 'that folder' });
}

const matches = (raw: RawDriveFile, kind: SearchableKind | null | undefined): boolean => {
  const isFolder = raw.mimeType === FOLDER_MIME;
  if (kind === 'FOLDER') return isFolder;
  return !isFolder;
};

const joinPath = (path: string, name: string): string => (path ? `${path} / ${name}` : name);

/**
 * Every file below a folder (not the folders themselves, unless kind is
 * FOLDER), following every page of every folder up to the limits.
 */
export async function walkFolder(rootId: string, fields: string, kind: SearchableKind | null | undefined, limits: ScanLimits): Promise<ScanResult> {
  const needed = fields.includes('mimeType') ? fields : `${fields},mimeType`;
  const withName = needed.includes('name') ? needed : `${needed},name`;
  const files: ScannedFile[] = [];
  let queue: { id: string; path: string; depth: number }[] = [{ id: rootId, path: '', depth: 0 }];
  let foldersScanned = 0;
  let truncated = false;

  const readFolder = async (folder: { id: string; path: string; depth: number }) => {
    const found: { id: string; path: string; depth: number }[] = [];
    let token = '';
    do {
      const page = await childrenPage(folder.id, withName, kind, token);
      for (const raw of page.files ?? []) {
        if (raw.mimeType === FOLDER_MIME && raw.id) found.push({ id: raw.id, path: joinPath(folder.path, raw.name ?? ''), depth: folder.depth + 1 });
        if (matches(raw, kind)) files.push({ raw, path: folder.path, depth: folder.depth });
      }
      token = page.nextPageToken ?? '';
    } while (token && files.length < limits.maxFiles);
    if (token) truncated = true;
    return found;
  };

  while (queue.length > 0) {
    if (files.length >= limits.maxFiles || foldersScanned >= limits.maxFolders) {
      truncated = true;
      break;
    }
    const batch = queue.splice(0, Math.min(PARALLEL, limits.maxFolders - foldersScanned));
    foldersScanned += batch.length;
    const children = await Promise.all(batch.map(readFolder));
    queue = queue.concat(children.flat());
  }
  return { files: files.slice(0, limits.maxFiles), folders_scanned: foldersScanned, truncated: truncated || files.length > limits.maxFiles, incomplete: false };
}

/**
 * Every file the identity can see, across My Drive, Shared with me and the
 * Shared Drives (or one Shared Drive), page after page up to maxFiles.
 */
export async function listEverything(fields: string, kind: SearchableKind | null | undefined, sharedDriveId: string | null | undefined, maxFiles: number): Promise<ScanResult> {
  const clauses = ['trashed = false', kind ? KIND_CLAUSES[kind] : `mimeType != '${FOLDER_MIME}'`];
  const files: ScannedFile[] = [];
  let token = '';
  let incomplete = false;
  do {
    const query: Record<string, string> = {
      q: clauses.join(' and '),
      fields: `nextPageToken,incompleteSearch,files(${fields})`,
      pageSize: String(LIST_PAGE),
      includeItemsFromAllDrives: 'true',
      ...(sharedDriveId ? { corpora: 'drive', driveId: sharedDriveId } : { corpora: 'allDrives' }),
    };
    if (token) query.pageToken = token;
    const page = await driveRequest<ListPage>('/files', { query, what: 'that search' });
    for (const raw of page.files ?? []) files.push({ raw, path: '', depth: 0 });
    incomplete ||= page.incompleteSearch === true;
    token = page.nextPageToken ?? '';
  } while (token && files.length < maxFiles);
  return { files: files.slice(0, maxFiles), folders_scanned: 0, truncated: token !== '' || files.length > maxFiles, incomplete };
}
