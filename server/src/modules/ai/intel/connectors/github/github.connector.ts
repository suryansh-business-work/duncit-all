import { pipeline, Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { INTEL_LIMITS } from '../../intel.constants';
import type { ProgressSlice } from '../../sync/intelSync.progress';
import type { ResolvedEntry } from '../intel.credentials';
import type { ConnectorDriver, SyncContext, TestResult } from '../intel.driver';
import { ProviderError } from '../intel.http';
import { gh, ghHeaders, GITHUB_API as API, repoKey, type RepoConfig } from './github.api';
import { fileKind, looksBinary, stripRoot } from './github.files';
import { syncActivity } from './github.activity';
import { TarReader, type TarEntry } from './tar.stream';

/**
 * GitHub: a token from the chosen Tech portal GITHUB entry. A full sync reads
 * each repository's branch as ONE tarball (streamed, so a big repo never sits
 * in memory); an incremental sync asks the compare API which files changed
 * since the last indexed commit and re-reads only those. Issues, pull requests
 * and commits are in github.activity.ts.
 */

export async function listBranches(entry: ResolvedEntry, owner: string, repo: string): Promise<string[]> {
  const rows = await gh<Array<{ name: string }>>(entry, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`);
  return rows.map((r) => r.name);
}

export interface RepoOption {
  owner: string;
  name: string;
  default_branch: string;
}

/** At most this many pages of 100 — enough for any account Intel indexes, bounded for a form picker. */
const MAX_REPO_PAGES = 5;

/**
 * Every repository the token can read (its own, collaborations and its
 * organisations'), most recently pushed first. Works for classic and
 * fine-grained tokens alike, so the owners offered are exactly those the
 * token reaches.
 */
export async function listRepos(entry: ResolvedEntry): Promise<RepoOption[]> {
  const out: RepoOption[] = [];
  for (let page = 1; page <= MAX_REPO_PAGES; page += 1) {
    const rows = await gh<Array<{ name: string; owner: { login: string }; default_branch?: string }>>(entry, `/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member&page=${page}`);
    out.push(...rows.map((r) => ({ owner: r.owner.login, name: r.name, default_branch: r.default_branch ?? 'main' })));
    if (rows.length < 100) break;
  }
  return out;
}

const blobUrl = (r: RepoConfig, path: string) => `https://github.com/${r.owner}/${r.repo}/blob/${encodeURIComponent(r.branch)}/${path}`;

async function emitFile(ctx: SyncContext, r: RepoConfig, path: string, data: Buffer): Promise<boolean> {
  const kind = fileKind(path);
  if (!kind || (kind === 'code' && !r.code) || (kind === 'doc' && !r.docs) || looksBinary(data)) return true;
  return ctx.emit({ external_id: `${repoKey(r)}:${path}`, title: `${repoKey(r)}/${path}`, url: blobUrl(r, path), text: data.toString('utf8'), code: kind === 'code', metadata: { repo: repoKey(r), path, branch: r.branch } });
}

/** How many files the tarball will hand over, or 0 when GitHub cannot say (a tree too large to list). */
async function fileCount(ctx: SyncContext, r: RepoConfig): Promise<number> {
  try {
    const tree = await gh<{ truncated?: boolean; tree?: Array<{ type: string; size?: number }> }>(ctx.entry, `/repos/${r.owner}/${r.repo}/git/trees/${encodeURIComponent(r.branch)}?recursive=1`);
    if (tree.truncated) return 0;
    return (tree.tree ?? []).filter((f) => f.type === 'blob' && (f.size ?? 0) <= INTEL_LIMITS.maxIndexedFileBytes).length;
  } catch (error) {
    // Only the percentage needs it: the files are read all the same.
    logs.server.debug('intel', 'github.fileCount', { error, repo: repoKey(r) });
    return 0;
  }
}

/** A file out of the known total, or just how many were read: an unknown total is never turned into a percentage. */
function reportFile(progress: ProgressSlice, repo: string, files: number, total: number): void {
  if (total > 0) progress.set(files / total, `${repo} · ${files} / ${total}`);
  else progress.set(0, `${repo} · ${files}`);
}

async function fullFiles(ctx: SyncContext, r: RepoConfig, progress: ProgressSlice): Promise<number> {
  const total = await fileCount(ctx, r);
  const res = await fetch(`${API}/repos/${r.owner}/${r.repo}/tarball/${encodeURIComponent(r.branch)}`, { headers: ghHeaders(ctx.entry), redirect: 'follow', signal: AbortSignal.timeout(10 * 60_000) });
  if (!res.ok || !res.body) throw new ProviderError(`Could not download ${repoKey(r)}@${r.branch} (HTTP ${res.status})`, res.status);
  const queue: TarEntry[] = [];
  const reader = new TarReader(INTEL_LIMITS.maxIndexedFileBytes, (e) => queue.push(e));
  // pipeline, not .pipe(): .pipe() does not forward the download's error, so the
  // 10-minute timeout firing mid-body was an uncaught exception that restarted the
  // server. pipeline destroys gunzip with that error and the loop below rethrows it.
  // The callback has nothing to add: the same error reaches the caller through the loop.
  const gunzip = pipeline(Readable.fromWeb(res.body as never), createGunzip(), () => undefined);
  let files = 0;
  for await (const chunk of gunzip) {
    reader.push(chunk as Buffer);
    while (queue.length) {
      const entry = queue.shift();
      if (!entry) break;
      if (!(await emitFile(ctx, r, stripRoot(entry.path), entry.data))) {
        gunzip.destroy();
        return files;
      }
      files += 1;
      reportFile(progress, repoKey(r), files, total);
    }
  }
  return files;
}

async function changedFiles(ctx: SyncContext, r: RepoConfig, range: { base: string; head: string }, progress: ProgressSlice): Promise<number | null> {
  const { base, head } = range;
  const diff = await gh<{ files?: Array<{ filename: string; status: string; previous_filename?: string }> }>(ctx.entry, `/repos/${r.owner}/${r.repo}/compare/${base}...${head}`);
  const files = diff.files ?? [];
  if (files.length >= 300) return null; // the compare API truncates — fall back to a full read
  for (const [index, f] of files.entries()) {
    progress.set(index / files.length, `${repoKey(r)} · ${index + 1} / ${files.length}`);
    if (f.previous_filename) await ctx.remove(`${repoKey(r)}:${f.previous_filename}`);
    if (f.status === 'removed') {
      await ctx.remove(`${repoKey(r)}:${f.filename}`);
      continue;
    }
    if (!fileKind(f.filename)) continue;
    const content = await gh<{ content?: string; size?: number }>(ctx.entry, `/repos/${r.owner}/${r.repo}/contents/${f.filename.split('/').map(encodeURIComponent).join('/')}?ref=${head}`).catch(() => null);
    if (!content?.content || (content.size ?? 0) > INTEL_LIMITS.maxIndexedFileBytes) continue;
    if (!(await emitFile(ctx, r, f.filename, Buffer.from(content.content, 'base64')))) break;
  }
  return files.length;
}

const reposOf = (config: Record<string, unknown>): RepoConfig[] => (config.repos as RepoConfig[] | undefined) ?? [];

/** Files are most of a repository's work; issues, pull requests and commits are the rest. */
const FILES_SHARE = 0.8;

async function syncFiles(ctx: SyncContext, r: RepoConfig, range: { base: string | undefined; head: string }, progress: ProgressSlice): Promise<void> {
  const { base, head } = range;
  let changed: number | null = null;
  if (ctx.mode === 'INCREMENTAL' && base && base !== head) changed = await changedFiles(ctx, r, { base, head }, progress);
  if (ctx.mode === 'INCREMENTAL' && base === head) changed = 0;
  changed ??= await fullFiles(ctx, r, progress);
  ctx.log(`${repoKey(r)}@${r.branch}: ${changed} file(s) read`);
}

export const githubDriver: ConnectorDriver = {
  // The form and the server both refuse a connector without a repository.
  setup: () => '',

  async test(connector, entry): Promise<TestResult> {
    try {
      const user = await gh<{ login?: string }>(entry, '/user').catch(() => ({ login: undefined }));
      const repos = reposOf(connector.config);
      const details: string[] = [];
      let ok = true;
      for (const r of repos) {
        const reachable = await gh(entry, `/repos/${r.owner}/${r.repo}/branches/${encodeURIComponent(r.branch)}`).then(() => true).catch(() => false);
        ok &&= reachable;
        details.push(`${repoKey(r)}@${r.branch}: ${reachable ? 'reachable' : 'not reachable'}`);
      }
      const who = user.login ? ' as ' + user.login : '';
      return { ok, message: ok ? `Connected${who}.` : 'Some repositories or branches could not be reached.', details };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : 'Connection failed', details: [] };
    }
  },

  async sync(ctx: SyncContext) {
    const shas = (ctx.cursor.shas as Record<string, string> | undefined) ?? {};
    const repos = reposOf(ctx.connector.config);
    await inSequence(repos, async (r, index) => {
      const progress = ctx.progress.part(index, repos.length);
      progress.set(0, repoKey(r));
      const head = (await gh<{ sha: string }>(ctx.entry, `/repos/${r.owner}/${r.repo}/commits/${encodeURIComponent(r.branch)}`)).sha;
      if (r.code || r.docs) await syncFiles(ctx, r, { base: shas[repoKey(r)], head }, progress.between(0, FILES_SHARE));
      await syncActivity(ctx, r, progress.between(FILES_SHARE, 1));
      shas[repoKey(r)] = head;
    });
    ctx.cursor.shas = shas;
  },
};
