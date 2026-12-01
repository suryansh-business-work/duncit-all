import { inSequenceWhile } from '@utils/in-sequence';
import type { ProgressSlice } from '../../sync/intelSync.progress';
import type { EmittedDocument, SyncContext } from '../intel.driver';
import { gh, type RepoConfig } from './github.api';

/**
 * Issues, pull requests and commits for one repository. Incremental runs ask
 * only for what changed since the last run (`since`); full runs read the most
 * recent items up to a cap, so a very old repository does not cost a fortune.
 */

const MAX_PAGES = 5;
const MAX_COMMIT_PAGES = 3;

interface Issue {
  number: number;
  title: string;
  body?: string | null;
  state: string;
  html_url: string;
  updated_at: string;
  user?: { login?: string };
  labels?: Array<{ name?: string } | string>;
  pull_request?: unknown;
}

interface Commit {
  sha: string;
  html_url: string;
  commit: { message: string; author?: { name?: string; date?: string } };
}

const labelNames = (labels: Issue['labels']) => (labels ?? []).map((l) => (typeof l === 'string' ? l : (l.name ?? ''))).filter(Boolean);

/** An issue or a pull request as one document. */
function issueDocument(r: RepoConfig, i: Issue): EmittedDocument {
  const kind = i.pull_request ? 'Pull request' : 'Issue';
  const repo = `${r.owner}/${r.repo}`;
  const labels = labelNames(i.labels).join(', ') || 'none';
  return {
    external_id: `${repo}:${i.pull_request ? 'pr' : 'issue'}:${i.number}`,
    title: `${repo} ${kind.toLowerCase()} #${i.number}: ${i.title}`,
    url: i.html_url,
    text: `${kind} #${i.number} (${i.state}) by ${i.user?.login ?? 'unknown'}\nLabels: ${labels}\n\n${i.body ?? ''}`,
    metadata: { repo, number: i.number, state: i.state },
    updated_at: new Date(i.updated_at),
  };
}

async function issues(ctx: SyncContext, r: RepoConfig, since: string | undefined, progress: ProgressSlice, page = 1): Promise<number> {
  progress.set((page - 1) / MAX_PAGES, `${r.owner}/${r.repo}`);
  const qs = new URLSearchParams({ state: 'all', sort: 'updated', direction: 'desc', per_page: '100', page: String(page), ...(since ? { since } : {}) });
  const rows = await gh<Issue[]>(ctx.entry, `/repos/${r.owner}/${r.repo}/issues?${qs}`);
  const wanted = rows.filter((i) => (i.pull_request ? r.prs : r.issues));
  let count = 0;
  const finished = await inSequenceWhile(wanted, async (i) => {
    const ok = await ctx.emit(issueDocument(r, i));
    if (ok) count += 1;
    return ok;
  });
  if (!finished || rows.length < 100 || page === MAX_PAGES) return count;
  return count + (await issues(ctx, r, since, progress, page + 1));
}

async function commits(ctx: SyncContext, r: RepoConfig, since: string | undefined, progress: ProgressSlice): Promise<number> {
  let count = 0;
  for (let page = 1; page <= MAX_COMMIT_PAGES; page += 1) {
    progress.set((page - 1) / MAX_COMMIT_PAGES, `${r.owner}/${r.repo}`);
    const qs = new URLSearchParams({ sha: r.branch, per_page: '100', page: String(page), ...(since ? { since } : {}) });
    const rows = await gh<Commit[]>(ctx.entry, `/repos/${r.owner}/${r.repo}/commits?${qs}`);
    for (const c of rows) {
      const date = c.commit.author?.date ?? new Date().toISOString();
      const ok = await ctx.emit({ external_id: `${r.owner}/${r.repo}:commit:${c.sha}`, title: `${r.owner}/${r.repo} commit ${c.sha.slice(0, 9)}: ${c.commit.message.split('\n')[0]?.slice(0, 100) ?? ''}`, url: c.html_url, text: `Commit ${c.sha} on ${r.branch} by ${c.commit.author?.name ?? 'unknown'} at ${date}\n\n${c.commit.message}`, metadata: { repo: `${r.owner}/${r.repo}`, sha: c.sha }, updated_at: new Date(date) });
      if (!ok) return count;
      count += 1;
    }
    if (rows.length < 100) break;
  }
  return count;
}

export async function syncActivity(ctx: SyncContext, r: RepoConfig, progress: ProgressSlice): Promise<void> {
  const key = `${r.owner}/${r.repo}`;
  const marks = (ctx.cursor.activity as Record<string, string> | undefined) ?? {};
  const since = ctx.mode === 'INCREMENTAL' ? marks[key] : undefined;
  const startedAt = new Date().toISOString();
  const issueCount = r.issues || r.prs ? await issues(ctx, r, since, progress.part(0, 2)) : 0;
  const commitCount = r.commits ? await commits(ctx, r, since, progress.part(1, 2)) : 0;
  marks[key] = startedAt;
  ctx.cursor.activity = marks;
  ctx.log(`${key}: ${issueCount} issue(s)/PR(s), ${commitCount} commit(s)`);
}
