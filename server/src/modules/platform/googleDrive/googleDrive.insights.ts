import { reelMediaLinks } from '@modules/ai/reel/reel.media';
import { FILE_FIELDS, kindOf, toDriveFile, DRIVE_KINDS, type DriveFile, type DriveKind, type SearchableKind } from './googleDrive.files';
import { driveRequest } from './googleDrive.client';
import { listEverything, walkFolder, type ScanResult } from './googleDrive.scan';

/**
 * What is in the Drive: counts and sizes per kind, the account's storage, and
 * files that are byte-for-byte the same (Drive's MD5 of each file). Read only.
 */

/** How far one stats or duplicates run reads before it says it stopped early. */
export const SCAN_LIMITS = { maxFiles: 25_000, maxFolders: 2_000 } as const;

const STATS_FIELDS = 'id,mimeType,size';
const DUPLICATE_FIELDS = FILE_FIELDS;

export interface ScanScope {
  folderId?: string | null;
  sharedDriveId?: string | null;
  kind?: SearchableKind | null;
}

function scan(scope: ScanScope, fields: string): Promise<ScanResult> {
  if (scope.folderId) return walkFolder(scope.folderId, fields, scope.kind, SCAN_LIMITS);
  return listEverything(fields, scope.kind, scope.sharedDriveId, SCAN_LIMITS.maxFiles);
}

export interface KindStat {
  kind: DriveKind;
  count: number;
  bytes: number;
}

export interface DriveStats {
  files: number;
  total_bytes: number;
  folders_scanned: number;
  by_kind: KindStat[];
  truncated: boolean;
  incomplete: boolean;
  scanned_at: string;
}

/** Counts and bytes per kind; kinds with no files are left out. */
export function tally(result: ScanResult): DriveStats {
  const byKind = new Map<DriveKind, KindStat>();
  let total = 0;
  for (const { raw } of result.files) {
    const kind = kindOf(raw.mimeType ?? '');
    const bytes = Number(raw.size) || 0;
    const stat = byKind.get(kind) ?? { kind, count: 0, bytes: 0 };
    stat.count += 1;
    stat.bytes += bytes;
    byKind.set(kind, stat);
    total += bytes;
  }
  return {
    files: result.files.length,
    total_bytes: total,
    folders_scanned: result.folders_scanned,
    by_kind: DRIVE_KINDS.flatMap((kind) => (byKind.has(kind) ? [byKind.get(kind) as KindStat] : [])),
    truncated: result.truncated,
    incomplete: result.incomplete,
    scanned_at: new Date().toISOString(),
  };
}

export async function mediaStats(scope: ScanScope): Promise<DriveStats> {
  return tally(await scan(scope, STATS_FIELDS));
}

export interface DuplicateGroup {
  md5_checksum: string;
  size_bytes: number;
  count: number;
  /** Bytes that would be freed by keeping one copy. */
  wasted_bytes: number;
  files: DriveFile[];
}

/** Files with the same MD5 and size, biggest waste first. Folders and Google Docs have no MD5 and are never grouped. */
export function groupDuplicates(files: DriveFile[], maxGroups: number): { groups: DuplicateGroup[]; total_groups: number; wasted_bytes: number } {
  const groups = new Map<string, DriveFile[]>();
  for (const file of files) {
    if (!file.md5_checksum) continue;
    const key = `${file.md5_checksum}:${file.size_bytes}`;
    groups.set(key, [...(groups.get(key) ?? []), file]);
  }
  const found = [...groups.values()]
    .filter((same) => same.length > 1)
    .map((same) => ({
      md5_checksum: same[0].md5_checksum,
      size_bytes: same[0].size_bytes,
      count: same.length,
      wasted_bytes: same[0].size_bytes * (same.length - 1),
      files: same,
    }))
    .sort((a, b) => b.wasted_bytes - a.wasted_bytes || b.count - a.count);
  return { groups: found.slice(0, maxGroups), total_groups: found.length, wasted_bytes: found.reduce((sum, group) => sum + group.wasted_bytes, 0) };
}

export async function duplicates(scope: ScanScope, maxGroups: number) {
  const result = await scan(scope, DUPLICATE_FIELDS);
  const links = await reelMediaLinks();
  const grouped = groupDuplicates(
    result.files.map(({ raw }) => toDriveFile(raw, links)),
    maxGroups
  );
  return { ...grouped, files_scanned: result.files.length, truncated: result.truncated, incomplete: result.incomplete };
}

interface RawAbout {
  user?: { emailAddress?: string; displayName?: string };
  storageQuota?: { limit?: string; usage?: string; usageInDrive?: string; usageInDriveTrash?: string };
}

export interface DriveAbout {
  email: string;
  display_name: string;
  /** 0 when the account's storage has no limit (some Workspace plans). */
  limit_bytes: number;
  usage_bytes: number;
  drive_bytes: number;
  trash_bytes: number;
}

/** Who Google says the identity is, and its storage. */
export async function about(): Promise<DriveAbout> {
  const data = await driveRequest<RawAbout>('/about', {
    query: { fields: 'user(emailAddress,displayName),storageQuota(limit,usage,usageInDrive,usageInDriveTrash)' },
    what: 'the account details',
    allDrives: false,
  });
  const quota = data.storageQuota ?? {};
  return {
    email: data.user?.emailAddress ?? '',
    display_name: data.user?.displayName ?? '',
    limit_bytes: Number(quota.limit) || 0,
    usage_bytes: Number(quota.usage) || 0,
    drive_bytes: Number(quota.usageInDrive) || 0,
    trash_bytes: Number(quota.usageInDriveTrash) || 0,
  };
}
