/** Run with `node --test scripts/lib/merge-ready.test.mjs`. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkState, githubApi, judge, main, newestRuns, readStates, STAGING_CHECKS, summaryTable, waitForStagingChecks } from './merge-ready.mjs';

const SHA = 'abcdef1234567890abcdef1234567890abcdef12';
const run = (id, name, status = 'completed', conclusion = 'success', extra = {}) => ({ id, name, status, conclusion, event: 'push', head_branch: 'staging', ...extra });
const always = STAGING_CHECKS.find((c) => c.workflow === 'deploy');
const optional = STAGING_CHECKS.find((c) => c.workflow === 'Server CI');
const sonar = STAGING_CHECKS.find((c) => c.job);

/** A fake REST API: answers the runs list and the Sonar run's jobs, counting the calls. */
function fakeApi(answers) {
  const calls = [];
  const api = async (path) => {
    calls.push(path);
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return { api, calls };
}

const allGreen = () => ({
  workflow_runs: [run(1, 'Shared Gates'), run(2, 'deploy'), run(3, 'SonarQube Scan', 'in_progress', null), run(4, 'Portals CI')],
});
const sonarJobs = (status = 'completed', conclusion = 'success') => ({
  jobs: [
    { name: 'Build and analyze', status: 'queued', conclusion: null },
    { name: 'Tests passed', status, conclusion },
  ],
});

describe('newestRuns', () => {
  it('keeps only push runs on staging, the newest per workflow', () => {
    const runs = [run(5, 'deploy'), run(9, 'deploy'), run(7, 'deploy'), run(20, 'deploy', 'completed', 'success', { event: 'pull_request' }), run(30, 'deploy', 'completed', 'success', { head_branch: 'main' })];
    const newest = newestRuns(runs);
    assert.equal(newest.size, 1);
    assert.equal(newest.get('deploy').id, 9);
  });
});

describe('checkState', () => {
  it('waits for a workflow that always runs, however long it takes to appear', () => {
    assert.equal(checkState(always, undefined, undefined, true), 'pending');
  });

  it('waits for a path-filtered workflow during the grace period, then counts it as not run', () => {
    assert.equal(checkState(optional, undefined, undefined, false), 'pending');
    assert.equal(checkState(optional, undefined, undefined, true), 'not-run');
  });

  it('reads the run itself when no job is named', () => {
    assert.equal(checkState(always, run(1, 'deploy', 'in_progress', null), undefined, true), 'pending');
    assert.equal(checkState(always, run(1, 'deploy'), undefined, true), 'passed');
    assert.equal(checkState(always, run(1, 'deploy', 'completed', 'cancelled'), undefined, true), 'failed');
    assert.equal(checkState(always, run(1, 'deploy', 'completed', 'skipped'), undefined, true), 'failed');
  });

  it('reads only the named job, not the run around it', () => {
    const stillScanning = run(3, 'SonarQube Scan', 'in_progress', null);
    assert.equal(checkState(sonar, stillScanning, { status: 'completed', conclusion: 'success' }, true), 'passed');
    assert.equal(checkState(sonar, stillScanning, { status: 'completed', conclusion: 'failure' }, true), 'failed');
    assert.equal(checkState(sonar, stillScanning, { status: 'in_progress', conclusion: null }, true), 'pending');
  });

  it('waits for a named job that is not listed yet, and fails when the run ended without it', () => {
    assert.equal(checkState(sonar, run(3, 'SonarQube Scan', 'queued', null), undefined, true), 'pending');
    assert.equal(checkState(sonar, run(3, 'SonarQube Scan'), undefined, true), 'failed');
  });
});

describe('judge', () => {
  it('fails as soon as one check failed, even while others still run', () => {
    assert.equal(judge({ a: 'passed', b: 'pending', c: 'failed' }), 'failure');
  });

  it('waits while one check runs', () => {
    assert.equal(judge({ a: 'passed', b: 'pending' }), 'pending');
  });

  it('passes when every check passed or was not triggered', () => {
    assert.equal(judge({ a: 'passed', b: 'not-run' }), 'success');
  });
});

describe('readStates', () => {
  it('asks for the push runs of the commit and the Sonar run jobs', async () => {
    const { api, calls } = fakeApi([allGreen(), sonarJobs()]);
    const states = await readStates({ api, sha: SHA, graceOver: true });
    assert.equal(calls[0], `actions/runs?head_sha=${SHA}&event=push&branch=staging&per_page=100`);
    assert.equal(calls[1], 'actions/runs/3/jobs?filter=latest&per_page=100');
    assert.deepEqual(states, {
      'Shared Gates': 'passed',
      deploy: 'passed',
      'SonarQube Scan': 'passed',
      'Server CI': 'not-run',
      'Portals CI': 'passed',
      'Apps CI': 'not-run',
      'Websites CI': 'not-run',
    });
  });

  it('does not ask for jobs before the Sonar run exists', async () => {
    const { api, calls } = fakeApi([{ workflow_runs: [] }]);
    const states = await readStates({ api, sha: SHA, graceOver: false });
    assert.equal(calls.length, 1);
    assert.equal(states['SonarQube Scan'], 'pending');
  });
});

describe('waitForStagingChecks', () => {
  const clock = () => {
    let t = 0;
    return { now: () => t, sleep: async (ms) => { t += ms; } };
  };

  it('polls until the last check finishes, then passes', async () => {
    const { now, sleep } = clock();
    const logs = [];
    const { api } = fakeApi([allGreen(), sonarJobs('in_progress', null), allGreen(), sonarJobs()]);
    const out = await waitForStagingChecks({ api, sha: SHA, sleep, now, log: (l) => logs.push(l), intervalMs: 100_000 });
    assert.equal(out.verdict, 'success');
    assert.equal(logs.length, 1);
    assert.match(logs[0], /^waiting: .*SonarQube Scan: pending/);
  });

  it('answers failure without waiting for the rest', async () => {
    const { now, sleep } = clock();
    const runs = allGreen();
    runs.workflow_runs[1] = run(2, 'deploy', 'completed', 'failure');
    const { api } = fakeApi([runs, sonarJobs('in_progress', null)]);
    const out = await waitForStagingChecks({ api, sha: SHA, sleep, now, log: () => {} });
    assert.equal(out.verdict, 'failure');
    assert.equal(out.states.deploy, 'failed');
  });

  it('rides out a few failed API reads', async () => {
    const { now, sleep } = clock();
    const logs = [];
    const { api } = fakeApi([new Error('actions/runs answered 502'), allGreen(), sonarJobs()]);
    const out = await waitForStagingChecks({ api, sha: SHA, sleep, now, log: (l) => logs.push(l), graceMs: 0 });
    assert.equal(out.verdict, 'success');
    assert.deepEqual(logs, ['::warning::GitHub API: actions/runs answered 502 (attempt 1 of 10)']);
  });

  it('gives up after maxApiErrors failed reads in a row', async () => {
    const { now, sleep } = clock();
    const { api } = fakeApi([new Error('down'), new Error('down'), new Error('still down')]);
    await assert.rejects(waitForStagingChecks({ api, sha: SHA, sleep, now, log: () => {}, maxApiErrors: 3 }), /still down/);
  });
});

describe('githubApi', () => {
  it('reads this repository with the token', async () => {
    let seen;
    const fetchImpl = async (url, init) => {
      seen = { url, init };
      return { ok: true, json: async () => ({ hello: 1 }) };
    };
    const api = githubApi({ fetchImpl, token: 't0k', repo: 'org/repo' });
    assert.deepEqual(await api('actions/runs?x=1'), { hello: 1 });
    assert.equal(seen.url, 'https://api.github.com/repos/org/repo/actions/runs?x=1');
    assert.equal(seen.init.headers.authorization, 'Bearer t0k');
  });

  it('throws on a non-2xx answer, naming the path without its query', async () => {
    const api = githubApi({ fetchImpl: async () => ({ ok: false, status: 502 }), token: 't', repo: 'org/repo' });
    await assert.rejects(api('actions/runs?head_sha=1'), /^Error: actions\/runs answered 502$/);
  });
});

describe('summaryTable', () => {
  it('lists every check with its state', () => {
    assert.equal(summaryTable({ deploy: 'passed', 'Apps CI': 'not-run' }), '| Staging check | State |\n| --- | --- |\n| deploy | passed |\n| Apps CI | not-run |');
  });
});

describe('main', () => {
  const env = { GH_TOKEN: 't', REPO: 'org/repo', HEAD_SHA: SHA, HEAD_REPO: 'org/repo', HEAD_REF: 'staging' };
  const answering = (answers) => {
    const queue = [...answers];
    return async () => ({ ok: true, json: async () => queue.shift() });
  };

  it('refuses to run without its inputs', async () => {
    const logs = [];
    assert.equal(await main({ env: {}, log: (l) => logs.push(l) }), 1);
    assert.deepEqual(logs, ['::error::GH_TOKEN, REPO and HEAD_SHA are required']);
  });

  it('refuses a pull request that is not this repository staging branch', async () => {
    const logs = [];
    assert.equal(await main({ env: { ...env, HEAD_REPO: 'someone/fork' }, log: (l) => logs.push(l) }), 1);
    assert.equal(await main({ env: { ...env, HEAD_REF: 'feature' }, log: (l) => logs.push(l) }), 1);
    assert.match(logs[0], /comes from someone\/fork:staging/);
    assert.match(logs[1], /comes from org\/repo:feature/);
  });

  it('passes and writes the summary when every staging check passed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'merge-ready-'));
    const file = join(dir, 'summary.md');
    const logs = [];
    const code = await main({
      env: { ...env, GITHUB_STEP_SUMMARY: file },
      fetchImpl: answering([allGreen(), sonarJobs('in_progress', null), allGreen(), sonarJobs()]),
      log: (l) => logs.push(l),
      intervalMs: 1,
      graceMs: 0,
    });
    assert.equal(code, 0);
    assert.match(readFileSync(file, 'utf8'), /### Staging checks for abcdef123: success\n\n\| Staging check \| State \|/);
    assert.match(logs.at(-1), /^merge-ready: Shared Gates: passed/);
  });

  it('fails and names what failed', async () => {
    const runs = allGreen();
    runs.workflow_runs[0] = run(1, 'Shared Gates', 'completed', 'failure');
    const summaries = [];
    const logs = [];
    const code = await main({
      env,
      fetchImpl: answering([runs, sonarJobs()]),
      log: (l) => logs.push(l),
      summary: (_env, text) => summaries.push(text),
      graceMs: 0,
    });
    assert.equal(code, 1);
    assert.match(summaries[0], /: failure/);
    assert.equal(logs.at(-1), '::error::Not ready to merge, failed on staging: Shared Gates. Fix it, or re-run the failed job, then re-run this check.');
  });

  it('writes no summary file when the runner gives none', async () => {
    const code = await main({ env, fetchImpl: answering([allGreen(), sonarJobs()]), log: () => {}, graceMs: 0 });
    assert.equal(code, 0);
  });
});

describe('scripts/merge-ready.mjs', () => {
  it('exits 1 when started without its inputs', () => {
    const entry = fileURLToPath(new URL('../merge-ready.mjs', import.meta.url));
    const out = spawnSync(process.execPath, [entry], { env: { PATH: process.env.PATH }, encoding: 'utf8' });
    assert.equal(out.status, 1);
    assert.match(out.stdout, /GH_TOKEN, REPO and HEAD_SHA are required/);
  });
});
