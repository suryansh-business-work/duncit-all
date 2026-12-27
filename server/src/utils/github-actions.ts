import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';

/**
 * Starting a GitHub Actions workflow from a portal.
 *
 * This is the only outbound WRITE any of these features make: everything else
 * records what CI already did, and this makes CI do something. It lives in
 * utils rather than beside one caller because two now dispatch through it —
 * App Builds starts a mobile build, E2E Tests starts the suite — and two copies
 * of "what did GitHub mean by that status" would be two places for the operator
 * advice to drift.
 *
 * Deliberately small: dispatch, cancel, list and the links around them. A
 * dispatch answers 204 with no run id, so a run is never guessed from the list:
 * the workflow tells us who it is on its first report, or names itself in its
 * `run-name` (Reel Render), which `listWorkflowRuns` reads back.
 */

const GITHUB_API = 'https://api.github.com';

/** GitHub gets no longer than this to accept a dispatch. */
const TIMEOUT_MS = 15_000;

export interface GithubRepoConfig {
  token: string;
  owner: string;
  repo: string;
}

const readHeaders = (cfg: GithubRepoConfig) => ({
  Authorization: `Bearer ${cfg.token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});

const configError = () =>
  new GraphQLError(
    'GitHub is not configured. Add an access token, owner and repository in Environment Variables → GitHub.',
    { extensions: { code: 'BAD_REQUEST' } }
  );

/** The configured repo, or null when any part of it is missing. */
export async function githubRepoConfig(): Promise<GithubRepoConfig | null> {
  const [token, owner, repo] = await Promise.all([
    getRuntimeEnvValue('GITHUB_TOKEN'),
    getRuntimeEnvValue('GITHUB_OWNER'),
    getRuntimeEnvValue('GITHUB_REPO'),
  ]);
  const cfg = {
    token: String(token ?? '').trim(),
    owner: String(owner ?? '').trim(),
    repo: String(repo ?? '').trim(),
  };
  if (!cfg.token || !cfg.owner || !cfg.repo) return null;
  return cfg;
}

/** The configured repo, or a thrown error naming where to configure it. */
export async function requireGithubRepoConfig(): Promise<GithubRepoConfig> {
  const cfg = await githubRepoConfig();
  if (!cfg) throw configError();
  return cfg;
}

/** Where a workflow's runs are listed, filtered to one branch. */
export function workflowRunsUrl(cfg: GithubRepoConfig, workflowFile: string, ref: string): string {
  const query = new URLSearchParams({ query: `branch:${ref}` });
  return `https://github.com/${cfg.owner}/${cfg.repo}/actions/workflows/${workflowFile}?${query}`;
}

/**
 * What GitHub said, in words an operator can act on.
 *
 * The two failures that actually happen both answer with a status that reads
 * like something else: 404 is "the token cannot see this repo" far more often
 * than a missing workflow file, and 422 is almost always a ref whose copy of
 * the workflow does not declare the inputs being sent — which is what a
 * not-yet-merged workflow change looks like from here.
 */
function dispatchFailure(status: number, message: string, ref: string, workflowFile: string): GraphQLError {
  if (status === 404) {
    return new GraphQLError(
      `GitHub could not find ${workflowFile}, or the token cannot see the repository. Check the token has Actions: Read and write on it.`,
      { extensions: { code: 'BAD_GATEWAY', github_status: status } }
    );
  }
  if (status === 422) {
    return new GraphQLError(
      `GitHub refused the run: ${message} — usually the branch "${ref}" does not have a copy of ${workflowFile} that accepts these inputs. Merge the workflow change into that branch first.`,
      { extensions: { code: 'BAD_GATEWAY', github_status: status } }
    );
  }
  return new GraphQLError(`GitHub refused the run (HTTP ${status}): ${message}`, {
    extensions: { code: 'BAD_GATEWAY', github_status: status },
  });
}

/**
 * Ask GitHub to run a workflow. Resolves only when GitHub has ACCEPTED it
 * (204); every other answer throws, so a queued row is never left behind for a
 * run that was refused.
 */
export async function dispatchWorkflow(
  cfg: GithubRepoConfig,
  workflowFile: string,
  ref: string,
  inputs: Record<string, string>
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${GITHUB_API}/repos/${cfg.owner}/${cfg.repo}/actions/workflows/${workflowFile}/dispatches`, {
      method: 'POST',
      headers: { ...readHeaders(cfg), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref, inputs }),
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
      throw new GraphQLError(`GitHub did not answer within ${TIMEOUT_MS / 1000}s — nothing was started.`, {
        extensions: { code: 'BAD_GATEWAY' },
      });
    }
    throw new GraphQLError(`Could not reach GitHub: ${String(err?.message ?? err)}`, {
      extensions: { code: 'BAD_GATEWAY' },
    });
  } finally {
    clearTimeout(timer);
  }

  // 204 No Content is the ONLY success. A dispatch carries no body to read, so
  // anything else is a refusal whose reason is in the error payload.
  if (res.status === 204) return;
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  throw dispatchFailure(res.status, String(body.message ?? 'no reason given'), ref, workflowFile);
}

export interface WorkflowRun {
  id: number;
  /** The run's `run-name`. */
  title: string;
  /** `queued`, `in_progress`, `completed`, … */
  status: string;
  /** `success`, `failure`, `cancelled`, …; null until completed. */
  conclusion: string | null;
  url: string;
}

interface RawWorkflowRun {
  id: number;
  display_title?: string;
  status?: string;
  conclusion?: string | null;
  html_url?: string;
}

/** The dispatched runs of a workflow created since `since`, newest first (one page of 100). */
export async function listWorkflowRuns(cfg: GithubRepoConfig, workflowFile: string, since: Date): Promise<WorkflowRun[]> {
  const query = new URLSearchParams({ event: 'workflow_dispatch', per_page: '100', created: `>=${since.toISOString()}` });
  const res = await fetch(`${GITHUB_API}/repos/${cfg.owner}/${cfg.repo}/actions/workflows/${workflowFile}/runs?${query}`, {
    headers: readHeaders(cfg),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => ({}))) as { message?: string; workflow_runs?: RawWorkflowRun[] };
  if (!res.ok) {
    throw new GraphQLError(`GitHub refused to list the runs of ${workflowFile} (HTTP ${res.status}): ${String(body.message ?? 'no reason given')}`, {
      extensions: { code: 'BAD_GATEWAY', github_status: res.status },
    });
  }
  return (body.workflow_runs ?? []).map((run) => ({
    id: run.id,
    title: run.display_title ?? '',
    status: run.status ?? '',
    conclusion: run.conclusion ?? null,
    url: run.html_url ?? '',
  }));
}

/**
 * Ask GitHub to cancel a workflow run. Resolves when GitHub accepted the request
 * (202) or the run had already finished (409); throws on anything else.
 *
 * The last resort behind a stop button: a runner that is still reporting reads
 * its stop flag and winds down by itself, so this is only for one that has gone
 * quiet and would otherwise keep sending load nobody can see.
 */
export async function cancelWorkflowRun(cfg: GithubRepoConfig, runId: string): Promise<void> {
  const res = await fetch(`${GITHUB_API}/repos/${cfg.owner}/${cfg.repo}/actions/runs/${encodeURIComponent(runId)}/cancel`, {
    method: 'POST',
    headers: readHeaders(cfg),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 202 || res.status === 409) return;
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  throw new GraphQLError(`GitHub refused to cancel run ${runId} (HTTP ${res.status}): ${String(body.message ?? 'no reason given')}`, {
    extensions: { code: 'BAD_GATEWAY', github_status: res.status },
  });
}
