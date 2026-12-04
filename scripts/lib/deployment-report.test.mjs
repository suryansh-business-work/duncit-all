/** Run with `node --test scripts/lib/deployment-report.test.mjs`. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildDeploymentReport, judgeLatestDeployment } from './deployment-report.mjs';

const env = {
  GITHUB_RUN_ID: '123',
  GITHUB_RUN_ATTEMPT: '2',
  GITHUB_SHA: 'ABCDEF1234567890ABCDEF1234567890ABCDEF12',
  GITHUB_SERVER_URL: 'https://github.com',
  GITHUB_REPOSITORY: 'org/repo',
};

describe('buildDeploymentReport', () => {
  it('maps a run to a ledger row with the run link and the lower-cased release', () => {
    assert.deepEqual(buildDeploymentReport({ status: 'STARTED', services: ['server', 'tech'], env, smoke: null }), {
      run_id: '123-2',
      release: 'abcdef1234567890abcdef1234567890abcdef12',
      services: ['server', 'tech'],
      status: 'STARTED',
      run_url: 'https://github.com/org/repo/actions/runs/123',
    });
  });

  it('carries the smoke verdict and clips its summary', () => {
    const out = buildDeploymentReport({
      status: 'FAILED',
      services: ['crm'],
      env,
      smoke: { passed: false, summary: 'x'.repeat(5000) },
    });
    assert.equal(out.smoke_passed, false);
    assert.equal(out.smoke_summary.length, 2000);
  });

  it('ignores a smoke file without a verdict', () => {
    const out = buildDeploymentReport({ status: 'HEALTHY', services: [], env, smoke: { summary: 'partial' } });
    assert.equal('smoke_passed' in out, false);
  });

  it('drops service names the ledger would refuse', () => {
    const out = buildDeploymentReport({ status: 'HEALTHY', services: ['tech', 'Bad Name', 'x'.repeat(41)], env, smoke: null });
    assert.deepEqual(out.services, ['tech']);
  });

  it('works outside GitHub without a run link', () => {
    const out = buildDeploymentReport({ status: 'HEALTHY', services: [], env: {}, smoke: null });
    assert.equal(out.run_id, 'local-1');
    assert.equal(out.release, '');
    assert.equal('run_url' in out, false);
  });

  it('refuses an unknown status', () => {
    assert.throws(() => buildDeploymentReport({ status: 'DONE', services: [], env, smoke: null }), /status must be one of/);
  });
});

describe('judgeLatestDeployment', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  const row = (over) => ({
    release: 'abcdef1234567890',
    run_url: 'https://github.com/org/repo/actions/runs/9',
    status: 'HEALTHY',
    smoke_passed: true,
    started_at: '2026-12-02T11:50:00Z',
    ...over,
  });

  it('lets a healthy, smoke-passed staging deploy through', () => {
    const out = judgeLatestDeployment(row(), now);
    assert.equal(out.ok, true);
    assert.match(out.reason, /abcdef123 .*is HEALTHY/);
  });

  it('blocks when staging has no deployment on record', () => {
    assert.deepEqual(judgeLatestDeployment(null, now), { ok: false, reason: 'staging has no recorded deployment yet' });
  });

  it('blocks a HEALTHY row whose smoke failed', () => {
    assert.match(judgeLatestDeployment(row({ smoke_passed: false }), now).reason, /runtime smoke failed/);
  });

  it('blocks a failed or rolled back deploy and says why', () => {
    const out = judgeLatestDeployment(row({ status: 'ROLLED_BACK', smoke_summary: 'critical tech: pageerror boom' }), now);
    assert.equal(out.ok, false);
    assert.match(out.reason, /ended ROLLED_BACK: critical tech: pageerror boom/);
    assert.match(judgeLatestDeployment(row({ status: 'FAILED', run_url: undefined, run_id: '9-1' }), now).reason, /\(9-1\) ended FAILED$/);
  });

  it('blocks a deploy still running, and names one that died without reporting', () => {
    assert.match(judgeLatestDeployment(row({ status: 'STARTED' }), now).reason, /still running/);
    assert.match(
      judgeLatestDeployment(row({ status: 'STARTED', started_at: '2026-12-02T10:00:00Z' }), now).reason,
      /started 120 minutes ago and never finished/,
    );
  });

  it('copes with a row missing its release and links', () => {
    assert.match(judgeLatestDeployment({ status: 'FAILED' }, now).reason, /staging deployment {2}\(no run link\) ended FAILED/);
  });
});
