import { z } from 'zod';
import { badInput, FOLDER_MIME } from './googleDrive.client';
import { FILE_FIELDS, type RawDriveFile, type SearchableKind } from './googleDrive.files';
import { childrenPage } from './googleDrive.scan';

/**
 * A whole folder tree, a page at a time. The cursor carries the folders still
 * to read and where each one stopped, so following next_cursor until it is
 * empty visits every file below the folder exactly once — every sub-folder,
 * every Drive page. Nothing is kept on the server between calls.
 */

const PAGE = 200;
/** Folders the cursor may still hold; past this the rest are counted, not read. */
const MAX_PENDING = 1500;
export const MAX_CURSOR = 120_000;

const pendingSchema = z.object({
  id: z.string().regex(/^[\w-]{1,200}$/),
  path: z.string().max(2000),
  depth: z.number().int().min(0).max(100),
  token: z.string().max(4000),
});
const cursorSchema = z.object({ root: z.string().regex(/^[\w-]{1,200}$/), pending: z.array(pendingSchema).max(MAX_PENDING) });

type Pending = z.infer<typeof pendingSchema>;
type Cursor = z.infer<typeof cursorSchema>;

export const encodeCursor = (cursor: Cursor): string => Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');

export function decodeCursor(raw: string, root: string): Cursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw badInput('cursor: that is not a cursor from this listing. Leave it out to start again.');
  }
  const result = cursorSchema.safeParse(parsed);
  if (!result.success || result.data.root !== root) throw badInput('cursor: that is not a cursor from this listing. Leave it out to start again.');
  return result.data;
}

export interface TreeEntry {
  raw: RawDriveFile;
  path: string;
  depth: number;
}

export interface TreePage {
  entries: TreeEntry[];
  folders_read: number;
  next_cursor: string;
  /** Sub-folders deeper than max_depth, or past the pending limit, that were not opened. */
  skipped_folders: number;
}

export interface TreeRequest {
  root: string;
  kind?: SearchableKind | null;
  maxFiles: number;
  maxDepth: number;
  includeFolders: boolean;
  cursor?: string | null;
}

const joinPath = (path: string, name: string): string => (path ? `${path} / ${name}` : name);

/**
 * One stretch of the walk: Drive pages are read until max_files entries are in
 * hand or the tree is done. A page is never cut in half (its token would skip
 * the rest), so a stretch can hold up to one page (200) more than max_files.
 */
export async function treePage(request: TreeRequest): Promise<TreePage> {
  const pending: Pending[] = request.cursor ? decodeCursor(request.cursor, request.root).pending : [{ id: request.root, path: '', depth: 0, token: '' }];
  const entries: TreeEntry[] = [];
  let foldersRead = 0;
  let skipped = 0;
  const kind = request.kind === 'FOLDER' ? null : request.kind;

  while (pending.length > 0 && entries.length < request.maxFiles) {
    const head = pending[0];
    const page = await childrenPage(head.id, FILE_FIELDS, kind, head.token, PAGE);
    for (const raw of page.files ?? []) {
      const isFolder = raw.mimeType === FOLDER_MIME;
      if (isFolder && raw.id) {
        const child = { id: raw.id, path: joinPath(head.path, raw.name ?? ''), depth: head.depth + 1, token: '' };
        if (child.depth <= request.maxDepth && pending.length < MAX_PENDING) pending.push(child);
        else skipped += 1;
      }
      const wanted = isFolder ? request.includeFolders || request.kind === 'FOLDER' : request.kind !== 'FOLDER';
      if (wanted) entries.push({ raw, path: head.path, depth: head.depth });
    }
    if (page.nextPageToken) {
      head.token = page.nextPageToken;
    } else {
      pending.shift();
      foldersRead += 1;
    }
  }
  const next = pending.length > 0 ? encodeCursor({ root: request.root, pending }) : '';
  if (next.length > MAX_CURSOR) throw badInput('This folder tree is too wide to list in one go. List its sub-folders one by one.');
  return { entries, folders_read: foldersRead, next_cursor: next, skipped_folders: skipped };
}
