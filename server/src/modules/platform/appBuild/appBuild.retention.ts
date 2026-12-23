/**
 * Build retention for the VPS build store.
 *
 * Every CI app build drops an APK + AAB or an IPA (about 100–190 MB) in the
 * store, about 250 files a day on staging. Nothing removed them, so by
 * 2026-12-23 the two stores held 156 GB and the shared disk was nine days from
 * full.
 *
 * Kept, per app × environment × platform: the newest KEEP_SUCCESSFUL builds that
 * succeeded, the newest one that reached a store, and anything still queued,
 * running or being pushed to a store. Every other build loses its FILES, never
 * its row: the row is the history (who built what, from which commit), and its
 * artifact_error says why the download is gone. A file in the store that no row
 * names is removed once it is a day old; an upload still in flight has no row
 * yet, and sub-folders (Reel Studio's exports) are never touched.
 */
import fs from 'node:fs';
import path from 'node:path';
import { logs } from '@observability/log';
import { artifactsRoot, deleteArtifact } from '@modules/platform/upload/buildArtifactStore';
import { recordDeletedFiles } from '@modules/platform/uploadedFile/uploadedFile.recorder';
import { AppBuildModel, type IAppBuild } from './appBuild.model';

/** Successful builds per app × environment × platform that keep their files. */
export const KEEP_SUCCESSFUL = 2;
export const PRUNED_NOTE = 'Removed by build retention: only the newest builds keep their files.';
export const ORPHAN_MIN_AGE_MS = 24 * 60 * 60_000;
const ARTIFACT_FILE = /\.(apk|aab|ipa)$/i;

export type RetentionRow = Pick<
  IAppBuild,
  'build_no' | 'app' | 'app_env' | 'platform' | 'status' | 'artifacts' | 'artifact_file_id' | 'play_releases' | 'app_store_releases'
> & { _id: unknown };

const PROJECTION = 'build_no app app_env platform status artifacts artifact_file_id play_releases app_store_releases';

/** The stored file names a row points at: its artifacts, or the single file of a row from before there were several. */
export function filesOf(row: Pick<RetentionRow, 'artifacts' | 'artifact_file_id'>): string[] {
  const names = [...(row.artifacts ?? []).map((a) => a.file_id), row.artifact_file_id].filter(Boolean);
  return [...new Set(names)];
}

/** DUN-BLD-000123 → 123. The sequence is global and never reused, so it orders builds even where createdAt is missing. */
const sequenceOf = (buildNo: string): number => Number(/(\d+)$/.exec(buildNo)?.[1] ?? 0);

/** The rows whose files stay. Rows without an app or environment are the member app in production, as the schema defaults say. */
export function keptBuilds<T extends RetentionRow>(rows: T[], keepSuccessful = KEEP_SUCCESSFUL): Set<T> {
  const newestFirst = [...rows].sort((a, b) => sequenceOf(b.build_no) - sequenceOf(a.build_no));
  const successes = new Map<string, number>();
  const released = new Set<string>();
  const kept = new Set<T>();
  for (const row of newestFirst) {
    const track = `${row.app ?? 'DUNCIT'}/${row.app_env ?? 'PRODUCTION'}/${row.platform}`;
    const pushes = [...(row.play_releases ?? []), ...(row.app_store_releases ?? [])];
    let keep = row.status === 'QUEUED' || row.status === 'RUNNING' || pushes.some((p) => p.status === 'PUSHING');
    if (row.status === 'SUCCESS') {
      const seen = (successes.get(track) ?? 0) + 1;
      successes.set(track, seen);
      keep ||= seen <= keepSuccessful;
    }
    if (!released.has(track) && pushes.some((p) => p.status === 'RELEASED')) {
      released.add(track);
      keep = true;
    }
    if (keep) kept.add(row);
  }
  return kept;
}

/** Top-level artifact files no row names, a day old or more. */
async function removeOrphans(referenced: Set<string>, now: number): Promise<string[]> {
  const root = artifactsRoot();
  const entries = await fs.promises.readdir(root, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const removed: string[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !ARTIFACT_FILE.test(entry.name) || referenced.has(entry.name)) continue;
    const { mtimeMs } = await fs.promises.stat(path.join(root, entry.name));
    if (now - mtimeMs < ORPHAN_MIN_AGE_MS) continue;
    await deleteArtifact(entry.name);
    removed.push(entry.name);
  }
  return removed;
}

export interface RetentionResult {
  builds: number;
  files: number;
  orphans: number;
}

/** One pass: prune the files of every build retention does not keep, then the orphans. Safe to run again at any time. */
export async function pruneOldBuilds(now = Date.now()): Promise<RetentionResult> {
  const rows = await AppBuildModel.find({}, PROJECTION).lean<RetentionRow[]>();
  const kept = keptBuilds(rows);
  const removed: string[] = [];
  let builds = 0;
  for (const row of rows) {
    const files = filesOf(row);
    if (kept.has(row) || !files.length) continue;
    for (const file of files) await deleteArtifact(file);
    await AppBuildModel.updateOne(
      { _id: row._id },
      {
        $set: {
          artifacts: (row.artifacts ?? []).map((a) => ({ ...a, url: '', file_id: '', error: a.error || PRUNED_NOTE })),
          artifact_url: '',
          artifact_file_id: '',
          artifact_error: PRUNED_NOTE,
        },
      }
    );
    removed.push(...files);
    builds += 1;
  }
  const orphans = await removeOrphans(new Set(rows.flatMap(filesOf)), now);
  const all = [...removed, ...orphans];
  if (all.length) recordDeletedFiles({ store: 'VPS', fileIds: all.map((file) => `app-builds/${file}`), reason: 'Build retention' });
  const result = { builds, files: removed.length, orphans: orphans.length };
  logs.server.info('appBuild', 'retention', { ...result });
  return result;
}
