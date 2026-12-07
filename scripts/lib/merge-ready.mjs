/**
 * merge-ready: the check `main` requires before a staging -> main merge.
 *
 * A pull request into main is the staging tip, and everything that proves it
 * already ran on that commit when it was pushed to staging. This waits for
 * those push runs and answers for them all at once:
 *
 *   - Shared Gates (package suites, contracts, lint, duplication),
 *   - the SonarQube workflow's `Tests passed` job (every server, portal and app
 *     suite under the test-failure ratchet). Only that job: the scan itself is
 *     advisory and never holds a merge,
 *   - deploy (the commit built, deployed to staging and passed its smoke test),
 *   - Server, Portals, Apps and Websites CI when the push touched their paths.
 *
 * Fails closed: a failed, cancelled or skipped run fails the check, a run that
 * never appears times the job out, and a pull request that is not this
 * repository's staging branch is refused before anything is read.
 */
import { appendFileSync } from 'node:fs';

export const STAGING_CHECKS = [
  { workflow: 'Shared Gates', always: true },
  { workflow: 'deploy', always: true },
  { workflow: 'SonarQube Scan', always: true, job: 'Tests passed' },
  { workflow: 'Server CI', always: false },
  { workflow: 'Portals CI', always: false },
  { workflow: 'Apps CI', always: false },
  { workflow: 'Websites CI', always: false },
];

/** The newest push run on staging for each workflow name. */
export function newestRuns(runs) {
  const byName = new Map();
  for (const run of runs) {
    if (run.event !== 'push' || run.head_branch !== 'staging') continue;
    const known = byName.get(run.name);
    if (!known || run.id > known.id) byName.set(run.name, run);
  }
  return byName;
}

/**
 * One check's state: passed, failed, pending or not-run. A path-filtered
 * workflow that has not appeared once the grace period is over was not
 * triggered by this push, so there is nothing of it to wait for.
 */
export function checkState(check, run, job, graceOver) {
  if (!run) return check.always || !graceOver ? 'pending' : 'not-run';
  if (check.job && !job) return run.status === 'completed' ? 'failed' : 'pending';
  const target = check.job ? job : run;
  if (target.status !== 'completed') return 'pending';
  return target.conclusion === 'success' ? 'passed' : 'failed';
}

/** failure as soon as one check failed, pending while one runs, else success. */
export function judge(states) {
  const values = Object.values(states);
  if (values.includes('failed')) return 'failure';
  if (values.includes('pending')) return 'pending';
  return 'success';
}

async function findJob(api, runId, name) {
  const { jobs } = await api(`actions/runs/${runId}/jobs?filter=latest&per_page=100`);
  return jobs.find((job) => job.name === name);
}

/** Every staging check's state for one commit. */
export async function readStates({ api, sha, graceOver }) {
  const { workflow_runs: runs } = await api(`actions/runs?head_sha=${sha}&event=push&branch=staging&per_page=100`);
  const newest = newestRuns(runs);
  const entries = await Promise.all(
    STAGING_CHECKS.map(async (check) => {
      const run = newest.get(check.workflow);
      const job = check.job && run ? await findJob(api, run.id, check.job) : undefined;
      return [check.workflow, checkState(check, run, job, graceOver)];
    }),
  );
  return Object.fromEntries(entries);
}

function describeStates(states) {
  return Object.entries(states)
    .map(([name, state]) => `${name}: ${state}`)
    .join(', ');
}

/**
 * Polls until every check has finished. GitHub's API answers 5xx now and then,
 * so a failed read is retried; only `maxApiErrors` failures in a row give up.
 */
export async function waitForStagingChecks({ api, sha, sleep, now, log, intervalMs = 30_000, graceMs = 90_000, maxApiErrors = 10 }) {
  const started = now();
  const poll = async (apiErrors) => {
    let states;
    try {
      states = await readStates({ api, sha, graceOver: now() - started >= graceMs });
    } catch (error) {
      if (apiErrors + 1 >= maxApiErrors) throw error;
      log(`::warning::GitHub API: ${error.message} (attempt ${apiErrors + 1} of ${maxApiErrors})`);
      await sleep(intervalMs);
      return poll(apiErrors + 1);
    }
    const verdict = judge(states);
    if (verdict !== 'pending') return { verdict, states };
    log(`waiting: ${describeStates(states)}`);
    await sleep(intervalMs);
    return poll(0);
  };
  return poll(0);
}

/** A reader for this repository's REST API that throws on any non-2xx answer. */
export function githubApi({ fetchImpl, token, repo }) {
  return async (path) => {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/${path}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`${path.split('?')[0]} answered ${res.status}`);
    return res.json();
  };
}

export function summaryTable(states) {
  const rows = Object.entries(states).map(([name, state]) => `| ${name} | ${state} |`);
  return ['| Staging check | State |', '| --- | --- |', ...rows].join('\n');
}

function appendSummary(env, text) {
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${text}\n\n`);
}

const realSleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** Entry point; answers the exit code. */
export async function main({ env, fetchImpl = fetch, sleep = realSleep, now = Date.now, log = console.log, summary = appendSummary, intervalMs, graceMs }) {
  const { GH_TOKEN, REPO, HEAD_SHA, HEAD_REPO, HEAD_REF } = env;
  if (!GH_TOKEN || !REPO || !HEAD_SHA) {
    log('::error::GH_TOKEN, REPO and HEAD_SHA are required');
    return 1;
  }
  if (HEAD_REPO !== REPO || HEAD_REF !== 'staging') {
    log(`::error::main only takes the staging branch of ${REPO}; this pull request comes from ${HEAD_REPO}:${HEAD_REF}.`);
    return 1;
  }
  const api = githubApi({ fetchImpl, token: GH_TOKEN, repo: REPO });
  const { verdict, states } = await waitForStagingChecks({ api, sha: HEAD_SHA, sleep, now, log, intervalMs, graceMs });
  summary(env, `### Staging checks for ${HEAD_SHA.slice(0, 9)}: ${verdict}\n\n${summaryTable(states)}`);
  if (verdict === 'success') {
    log(`merge-ready: ${describeStates(states)}`);
    return 0;
  }
  const failed = Object.keys(states).filter((name) => states[name] === 'failed');
  log(`::error::Not ready to merge, failed on staging: ${failed.join(', ')}. Fix it, or re-run the failed job, then re-run this check.`);
  return 1;
}
