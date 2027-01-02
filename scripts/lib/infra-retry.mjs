/**
 * Re-runs an app build whose failed jobs ALL failed for infrastructure reasons
 * (.github/workflows/infra-retry.yml). Two causes keep failing builds that
 * have nothing wrong with them:
 *   - GitHub has no hosted macOS machine free and gives up on the job ("not
 *     acquired by Runner"), which cancels it;
 *   - the runner cannot reach server.duncit.com (a deploy restarting it, or a
 *     route that drops that runner), so the CI client's retries run out.
 * A re-run gets a new machine and usually passes. A failure that is not one of
 * these — a compile error, a failing test, a refused token — is left alone, and
 * so is a run that already had MAX_ATTEMPTS tries, and a staging build that a
 * newer push has replaced.
 */
import { githubApi } from './merge-ready.mjs';

export const MAX_ATTEMPTS = 3;

/** A minute or two lets a deploy finish restarting the server before the re-run. */
export const RETRY_DELAY_MS = 120_000;

/** What a job's annotations or log show when the machine or the network failed it. */
export const INFRA_SIGNATURES = [
  /not acquired by Runner/i,
  /lost communication with the server/i,
  /runner has received a shutdown signal/i,
  /Connect Timeout Error/,
  /\b(ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND)\b/,
  /socket hang up/i,
  /GraphQL HTTP 50[0-4]\b/,
];

const FAILED = new Set(['failure', 'cancelled', 'timed_out']);

export const isInfra = (text) => INFRA_SIGNATURES.some((re) => re.test(text));

/** The jobs of the run's latest attempt that did not pass. */
export const failedJobs = (jobs) => jobs.filter((job) => FAILED.has(job.conclusion));

/**
 * Whether to re-run: only when every failed job shows an infrastructure cause.
 * `jobs` are `{ name, evidence }`, evidence being its annotations and log tail.
 */
export function decide({ attempt, jobs }) {
  if (attempt >= MAX_ATTEMPTS) return { retry: false, reason: `already tried ${attempt} times` };
  if (jobs.length === 0) return { retry: false, reason: 'no failed job' };
  const real = jobs.filter((job) => !isInfra(job.evidence)).map((job) => job.name);
  if (real.length > 0) return { retry: false, reason: `not an infrastructure failure: ${real.join(', ')}` };
  return { retry: true, reason: `infrastructure failure in ${jobs.map((job) => job.name).join(', ')}` };
}

/** The last lines of a job's log; a job that never got a machine has none. */
async function logTail({ fetchImpl, token, repo, jobId }) {
  const res = await fetchImpl(`https://api.github.com/repos/${repo}/actions/jobs/${jobId}/logs`, {
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) return '';
  return (await res.text()).split('\n').slice(-400).join('\n');
}

async function evidenceOf({ api, fetchImpl, token, repo, job }) {
  const annotations = await api(`check-runs/${job.id}/annotations`);
  const notes = annotations.map((a) => a.message).join('\n');
  return `${notes}\n${await logTail({ fetchImpl, token, repo, jobId: job.id })}`;
}

/**
 * True when a newer staging push has started the same workflow. Such a push
 * cancels the older build (the app workflows' concurrency), and re-running the
 * older one would enter the same group and cancel the newer build in turn.
 */
async function supersededOnStaging(api, runId) {
  const run = await api(`actions/runs/${runId}`);
  if (run.event !== 'push' || run.head_branch !== 'staging') return false;
  const { workflow_runs: latest } = await api(`actions/workflows/${run.workflow_id}/runs?branch=staging&event=push&per_page=1`);
  return (latest[0]?.run_number ?? 0) > run.run_number;
}

const realSleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** Entry point; answers the exit code. */
export async function main({ env, fetchImpl = fetch, sleep = realSleep, log = console.log, delayMs = RETRY_DELAY_MS }) {
  const { GH_TOKEN: token, REPO: repo, RUN_ID: runId } = env;
  const attempt = Number(env.RUN_ATTEMPT);
  if (!token || !repo || !runId || !attempt) {
    log('::error::GH_TOKEN, REPO, RUN_ID and RUN_ATTEMPT are required');
    return 1;
  }
  const api = githubApi({ fetchImpl, token, repo });
  const { jobs } = await api(`actions/runs/${runId}/attempts/${attempt}/jobs?per_page=100`);
  const failed = failedJobs(jobs);
  const withEvidence = [];
  for (const job of failed) withEvidence.push({ name: job.name, evidence: await evidenceOf({ api, fetchImpl, token, repo, job }) });
  const { retry, reason } = decide({ attempt, jobs: withEvidence });
  if (!retry) {
    log(`infra-retry: leaving run ${runId} as it is (${reason})`);
    return 0;
  }
  log(`infra-retry: ${reason}; re-running the failed jobs of run ${runId} in ${delayMs / 1000}s`);
  await sleep(delayMs);
  // Asked after the delay, so a push that arrived during it counts too.
  if (await supersededOnStaging(api, runId)) {
    log(`infra-retry: leaving run ${runId} as it is (a newer staging push superseded it)`);
    return 0;
  }
  const res = await fetchImpl(`https://api.github.com/repos/${repo}/actions/runs/${runId}/rerun-failed-jobs`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    log(`::error::re-running run ${runId} answered ${res.status}`);
    return 1;
  }
  log(`infra-retry: run ${runId} re-run requested (attempt ${attempt + 1} of ${MAX_ATTEMPTS})`);
  return 0;
}
