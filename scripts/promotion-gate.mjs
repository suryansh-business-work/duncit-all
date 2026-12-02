#!/usr/bin/env node
/**
 * Production promotion gate, ledger half: reads staging's latest Runtime
 * Health deployment and exits 1 unless it is HEALTHY with a passing smoke.
 * (.github/workflows/promotion-gate.yml then runs the strict runtime smoke
 * against staging itself.)
 *
 * Needs STAGING_SERVER_URL and DEPLOY_REPORT_TOKEN (staging's token). Unlike
 * the reporter this is NOT best effort: a ledger it cannot read blocks
 * promotion, because "could not check" must never mean "passed".
 */
import { appendFileSync } from 'node:fs';
import { judgeLatestDeployment } from './lib/deployment-report.mjs';

async function main() {
  const server = (process.env.STAGING_SERVER_URL ?? '').replace(/\/+$/, '');
  const token = process.env.DEPLOY_REPORT_TOKEN;
  if (!server || !token) throw new Error('STAGING_SERVER_URL and DEPLOY_REPORT_TOKEN are required');

  const res = await fetch(`${server}/runtime-health/deployments/latest`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status !== 200 && res.status !== 404) {
    throw new Error(`the staging ledger answered ${res.status}`);
  }
  const row = res.status === 404 ? null : await res.json();
  const { ok, reason } = judgeLatestDeployment(row);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Staging deployment: ${ok ? 'healthy' : 'BLOCKED'}\n\n${reason}\n\n`);
  }
  if (ok) {
    console.log(`promotion-gate: ${reason}`);
    return;
  }
  console.log(`::error::Production promotion blocked: ${reason}`);
  process.exitCode = 1;
}

main().catch((error) => {
  console.log(`::error::Production promotion blocked: ${error.message}`);
  process.exitCode = 1;
});
