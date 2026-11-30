import { escapedSearchRegex } from '@utils/table-query';
import type { MediaStoreName } from '@modules/platform/upload/mediaStore';
import { escapeRegExp } from '@modules/platform/upload/mediaUrl';
import { MediaFileModel } from './uploadedFile.model';
import { toPubFiles } from './uploadedFile.pub';

/**
 * A folder view over the records — the ImageKit library and the VPS store in
 * one tree, by the folder each file was filed under (the VPS store itself is
 * flat). `path` is a folder; the answer is its sub-folders, each with what it
 * holds beneath it, and the files directly in it, newest first.
 */

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 500;
/** How many distinct folders under one path are folded into children. */
const MAX_FOLDERS = 5000;

/** `/a/b/` → `/a/b`; empty, `/` or nonsense → `/`. */
export function normalizeBrowsePath(path?: string | null): string {
  const segments = (path ?? '').split('/').map((s) => s.trim()).filter(Boolean);
  return segments.length ? `/${segments.join('/')}` : '/';
}

export function clampBrowseLimit(limit?: number | null): number {
  const value = Math.round(Number(limit ?? DEFAULT_LIMIT));
  if (!Number.isFinite(value) || value < 1) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, value);
}

interface FolderRow {
  _id: string;
  files: number;
  bytes: number;
}

/** Fold every folder below `path` into its immediate children, summing what each holds. */
export function childFolders(path: string, rows: readonly FolderRow[]) {
  const prefix = path === '/' ? '/' : `${path}/`;
  const children = new Map<string, { name: string; path: string; files: number; bytes: number }>();
  for (const row of rows) {
    if (!row._id.startsWith(prefix)) continue;
    const name = row._id.slice(prefix.length).split('/')[0];
    if (!name) continue;
    const child = children.get(name) ?? { name, path: `${prefix}${name}`, files: 0, bytes: 0 };
    child.files += row.files;
    child.bytes += row.bytes;
    children.set(name, child);
  }
  return [...children.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function uploadsBrowse(input: {
  path?: string | null;
  store?: MediaStoreName | null;
  search?: string | null;
  limit?: number | null;
}) {
  const path = normalizeBrowsePath(input.path);
  const base: Record<string, unknown> = { status: 'ACTIVE' };
  if (input.store) base.store = input.store;
  const term = input.search?.trim();
  if (term) base.file_name = escapedSearchRegex(term);
  const below = path === '/' ? /^\// : new RegExp(`^${escapeRegExp(path)}/`);
  const here = { ...base, folder: path };
  const [folderRows, docs, total] = await Promise.all([
    MediaFileModel.aggregate<FolderRow>([
      { $match: { ...base, folder: below } },
      { $group: { _id: '$folder', files: { $sum: 1 }, bytes: { $sum: '$size_bytes' } } },
      { $limit: MAX_FOLDERS },
    ]),
    MediaFileModel.find(here).sort({ created_at: -1 }).limit(clampBrowseLimit(input.limit)),
    MediaFileModel.countDocuments(here),
  ]);
  return { path, folders: childFolders(path, folderRows), files: await toPubFiles(docs), total_files: total };
}
