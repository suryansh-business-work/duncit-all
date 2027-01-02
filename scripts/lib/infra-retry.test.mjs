/** Run with `node --test scripts/lib/infra-retry.test.mjs`. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decide, failedJobs, isInfra, main, MAX_ATTEMPTS, RETRY_DELAY_MS } from './infra-retry.mjs';

const NO_RUNNER = 'The job was not acquired by Runner of type hosted even after multiple attempts';
const TIMEOUT = '✗ fetch-ios-signing: fetch failed: Connect Timeout Error (attempted address: server.duncit.com:443, timeout: 10000ms)';

describe('isInfra', () => {
  it('recognises the causes seen on real failed builds', () => {
    assert.equal(isInfra(NO_RUNNER), true);
    assert.equal(isInfra(TIMEOUT), true);
    assert.equal(isInfra('upload failed: read ECONNRESET'), true);
    assert.equal(isInfra('⚠ server request failed: GraphQL HTTP 502 — retrying'), true);
    assert.equal(isInfra('The hosted runner lost communication with the server.'), true);
  });

  it('does not treat a code or credential failure as infrastructure', () => {
    assert.equal(isInfra("error TS2322: Type 'string' is not assignable to type 'number'."), false);
    assert.equal(isInfra('GraphQL HTTP 401'), false);
    assert.equal(isInfra('GraphQL HTTP 5020 rows'), false);
    assert.equal(isInfra(''), false);
  });
});

describe('failedJobs', () => {
  it('keeps failed, cancelled and timed-out jobs and drops the rest', () => {
    const jobs = ['success', 'failure', 'cancelled', 'skipped', 'timed_out', null].map((conclusion, id) => ({ id, conclusion }));
    assert.deepEqual(
      failedJobs(jobs).map((j) => j.id),
      [1, 2, 4],
    );
  });
});

describe('decide', () => {
  it('re-runs when every failed job shows an infrastructure cause', () => {
    const verdict = decide({ attempt: 1, jobs: [{ name: 'CRM IPA', evidence: NO_RUNNER }, { name: 'signing', evidence: TIMEOUT }] });
    assert.deepEqual(verdict, { retry: true, reason: 'infrastructure failure in CRM IPA, signing' });
  });

  it('leaves the run alone when any failed job has a real cause', () => {
    const verdict = decide({ attempt: 1, jobs: [{ name: 'a', evidence: NO_RUNNER }, { name: 'b', evidence: 'Test failed' }] });
    assert.deepEqual(verdict, { retry: false, reason: 'not an infrastructure failure: b' });
  });

  it('stops once the run has had its last attempt', () => {
    assert.equal(decide({ attempt: MAX_ATTEMPTS - 1, jobs: [{ name: 'a', evidence: TIMEOUT }] }).retry, true);
    assert.deepEqual(decide({ attempt: MAX_ATTEMPTS, jobs: [{ name: 'a', evidence: TIMEOUT }] }), { retry: false, reason: `already tried ${MAX_ATTEMPTS} times` });
  });

  it('does nothing when no job failed', () => {
    assert.deepEqual(decide({ attempt: 1, jobs: [] }), { retry: false, reason: 'no failed job' });
  });
});

const ENV = { GH_TOKEN: 't', REPO: 'o/r', RUN_ID: '42', RUN_ATTEMPT: '1' };

const STAGING_RUN = { event: 'push', head_branch: 'staging', workflow_id: 9, run_number: 5 };
const LATEST = 'actions/workflows/9/runs?branch=staging&event=push&per_page=1';

/** A fake GitHub: answers by path, records every call. */
function fakeGitHub({ jobs, annotations = {}, logs = {}, rerunStatus = 201, source = STAGING_RUN, latest = [{ run_number: 5 }] }) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const path = url.replace('https://api.github.com/repos/o/r/', '');
    calls.push(`${init.method ?? 'GET'} ${path}`);
    const json = (body) => ({ ok: true, status: 200, json: async () => body });
    if (path.startsWith('actions/runs/42/attempts/')) return json({ jobs });
    if (path === 'actions/runs/42') return json(source);
    if (path === LATEST) return json({ workflow_runs: latest });
    const note = /^check-runs\/(\d+)\/annotations$/.exec(path);
    if (note) return json((annotations[note[1]] ?? []).map((message) => ({ message })));
    const log = /^actions\/jobs\/(\d+)\/logs$/.exec(path);
    if (log) return logs[log[1]] === undefined ? { ok: false, status: 404 } : { ok: true, status: 200, text: async () => logs[log[1]] };
    if (path === 'actions/runs/42/rerun-failed-jobs') return { ok: rerunStatus < 300, status: rerunStatus };
    throw new Error(`unexpected ${path}`);
  };
  return { fetchImpl, calls };
}

const run = async (gh, env = ENV) => {
  const lines = [];
  const slept = [];
  const code = await main({ env, fetchImpl: gh.fetchImpl, sleep: async (ms) => slept.push(ms), log: (l) => lines.push(l) });
  return { code, lines, slept };
};

describe('main', () => {
  it('re-runs the failed jobs after the delay when a job never got a machine', async () => {
    const gh = fakeGitHub({ jobs: [{ id: 7, name: 'CRM IPA', conclusion: 'cancelled' }, { id: 8, name: 'plan', conclusion: 'success' }], annotations: { 7: [NO_RUNNER] } });
    const { code, lines, slept } = await run(gh);
    assert.equal(code, 0);
    assert.deepEqual(slept, [RETRY_DELAY_MS]);
    assert.ok(gh.calls.includes('POST actions/runs/42/rerun-failed-jobs'));
    assert.match(lines.at(-1), /re-run requested \(attempt 2 of 3\)/);
  });

  it('reads the cause from the log when the annotations do not name it', async () => {
    const gh = fakeGitHub({ jobs: [{ id: 3, name: 'signing', conclusion: 'failure' }], annotations: { 3: ['Process completed with exit code 1.'] }, logs: { 3: `line\n${TIMEOUT}\n` } });
    const { code } = await run(gh);
    assert.equal(code, 0);
    assert.ok(gh.calls.includes('POST actions/runs/42/rerun-failed-jobs'));
  });

  it('leaves a real failure failed and re-runs nothing', async () => {
    const gh = fakeGitHub({ jobs: [{ id: 3, name: 'build', conclusion: 'failure' }], logs: { 3: 'error TS2322' } });
    const { code, lines, slept } = await run(gh);
    assert.equal(code, 0);
    assert.deepEqual(slept, []);
    assert.ok(!gh.calls.some((c) => c.startsWith('POST')));
    assert.match(lines[0], /leaving run 42 as it is \(not an infrastructure failure: build\)/);
  });

  it('reports a refused re-run as an error', async () => {
    const gh = fakeGitHub({ jobs: [{ id: 7, name: 'IPA', conclusion: 'cancelled' }], annotations: { 7: [NO_RUNNER] }, rerunStatus: 403 });
    const { code, lines } = await run(gh);
    assert.equal(code, 1);
    assert.equal(lines.at(-1), '::error::re-running run 42 answered 403');
  });

  const infraFailure = { jobs: [{ id: 7, name: 'IPA', conclusion: 'cancelled' }], annotations: { 7: [NO_RUNNER] } };

  it('leaves a staging build alone once a newer staging push has started the workflow', async () => {
    const gh = fakeGitHub({ ...infraFailure, latest: [{ run_number: 6 }] });
    const { code, lines, slept } = await run(gh);
    assert.equal(code, 0);
    assert.deepEqual(slept, [RETRY_DELAY_MS]);
    assert.ok(!gh.calls.some((c) => c.startsWith('POST')));
    assert.equal(lines.at(-1), 'infra-retry: leaving run 42 as it is (a newer staging push superseded it)');
  });

  it('re-runs a staging build when no push run is listed for the workflow', async () => {
    const gh = fakeGitHub({ ...infraFailure, latest: [] });
    await run(gh);
    assert.equal(gh.calls.at(-1), 'POST actions/runs/42/rerun-failed-jobs');
  });

  it('re-runs a main or hand-started build without looking for a newer push', async () => {
    for (const source of [
      { ...STAGING_RUN, head_branch: 'main' },
      { ...STAGING_RUN, event: 'workflow_dispatch' },
    ]) {
      const gh = fakeGitHub({ ...infraFailure, source, latest: [{ run_number: 6 }] });
      await run(gh);
      assert.ok(!gh.calls.includes(`GET ${LATEST}`));
      assert.equal(gh.calls.at(-1), 'POST actions/runs/42/rerun-failed-jobs');
    }
  });

  it('waits with a real timer when no sleep is given', async () => {
    const gh = fakeGitHub({ jobs: [{ id: 7, name: 'IPA', conclusion: 'cancelled' }], annotations: { 7: [NO_RUNNER] } });
    const code = await main({ env: ENV, fetchImpl: gh.fetchImpl, log: () => {}, delayMs: 0 });
    assert.equal(code, 0);
    assert.equal(gh.calls.at(-1), 'POST actions/runs/42/rerun-failed-jobs');
  });

  it('refuses to start without its inputs', async () => {
    const gh = fakeGitHub({ jobs: [] });
    const { code, lines } = await run(gh, { ...ENV, RUN_ATTEMPT: '' });
    assert.equal(code, 1);
    assert.equal(lines[0], '::error::GH_TOKEN, REPO, RUN_ID and RUN_ATTEMPT are required');
    assert.deepEqual(gh.calls, []);
  });
});
