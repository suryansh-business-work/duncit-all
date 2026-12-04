/**
 * Builds the body scripts/report-deployment.mjs sends to the server's
 * Runtime Health deployment ledger (POST /runtime-health/deployments).
 * Pure, so the mapping from a GitHub run to a ledger row is unit-tested.
 */

export const DEPLOYMENT_STATUSES = Object.freeze(['STARTED', 'HEALTHY', 'FAILED', 'ROLLED_BACK']);

const SERVICE = /^[a-z0-9-]{1,40}$/;
const SUMMARY_MAX = 2000;

/**
 * @param {object} input
 * @param {string} input.status    one of DEPLOYMENT_STATUSES
 * @param {string[]} input.services restarted services
 * @param {object} input.env       GITHUB_* variables of the run
 * @param {object|null} input.smoke the runtime-smoke result JSON, if the smoke ran
 */
export function buildDeploymentReport({ status, services, env, smoke }) {
  if (!DEPLOYMENT_STATUSES.includes(status)) {
    throw new Error(`status must be one of ${DEPLOYMENT_STATUSES.join(', ')} (got ${status})`);
  }
  const runId = `${env.GITHUB_RUN_ID ?? 'local'}-${env.GITHUB_RUN_ATTEMPT ?? '1'}`;
  const report = {
    run_id: runId,
    release: String(env.GITHUB_SHA ?? '').toLowerCase(),
    services: services.filter((s) => SERVICE.test(s)),
    status,
  };
  if (env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID) {
    report.run_url = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
  }
  if (smoke && typeof smoke.passed === 'boolean') {
    report.smoke_passed = smoke.passed;
    report.smoke_summary = String(smoke.summary ?? '').slice(0, SUMMARY_MAX);
  }
  return report;
}

/** A deploy still STARTED after this long died without reporting. */
const STUCK_AFTER_MS = 45 * 60 * 1000;

/**
 * May production take what staging runs? Judged on staging's latest ledger row.
 * `row` is the /runtime-health/deployments/latest body (null when none exists).
 * @returns {{ ok: boolean, reason: string }}
 */
export function judgeLatestDeployment(row, now = Date.now()) {
  if (!row) return { ok: false, reason: 'staging has no recorded deployment yet' };
  const what = `staging deployment ${String(row.release ?? '').slice(0, 9)} (${row.run_url ?? row.run_id ?? 'no run link'})`;
  if (row.status === 'HEALTHY') {
    if (row.smoke_passed === false) return { ok: false, reason: `${what} is HEALTHY but its runtime smoke failed` };
    return { ok: true, reason: `${what} is HEALTHY` };
  }
  if (row.status === 'STARTED') {
    const age = now - new Date(row.started_at).getTime();
    if (Number.isFinite(age) && age > STUCK_AFTER_MS) {
      return { ok: false, reason: `${what} started ${Math.round(age / 60000)} minutes ago and never finished` };
    }
    return { ok: false, reason: `${what} is still running; re-run this gate when it finishes` };
  }
  return { ok: false, reason: `${what} ended ${row.status}${row.smoke_summary ? `: ${row.smoke_summary}` : ''}` };
}
