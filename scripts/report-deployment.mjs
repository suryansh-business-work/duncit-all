#!/usr/bin/env node
/**
 * Writes one row of the Runtime Health deployment ledger:
 *
 *   node scripts/report-deployment.mjs --status STARTED|HEALTHY|FAILED|ROLLED_BACK \
 *     --services "server tech" [--smoke /tmp/smoke.json]
 *
 * Needs SERVER_URL and DEPLOY_REPORT_TOKEN (HMAC of 'duncit-deploy-report-v1'
 * with the environment's JWT secret, derived in deploy.yml). Best effort by
 * design: a ledger that cannot be written prints a warning and exits 0, so it
 * can never block or fail a deploy — the deploy's own checks decide that.
 */
import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { buildDeploymentReport } from './lib/deployment-report.mjs';
import { parseServiceList } from './lib/runtime-smoke.mjs';

const { values: args } = parseArgs({
  options: {
    status: { type: 'string' },
    services: { type: 'string', default: '' },
    smoke: { type: 'string', default: '' },
  },
});

function readSmoke(file) {
  if (!file || !existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    console.log(`::warning::report-deployment: could not read ${file}: ${error.message}`);
    return null;
  }
}

async function main() {
  const server = (process.env.SERVER_URL ?? '').replace(/\/+$/, '');
  const token = process.env.DEPLOY_REPORT_TOKEN;
  if (!server || !token) {
    console.log('::warning::report-deployment: SERVER_URL or DEPLOY_REPORT_TOKEN missing; ledger not written');
    return;
  }
  const body = buildDeploymentReport({
    status: args.status,
    services: parseServiceList(args.services),
    env: process.env,
    smoke: readSmoke(args.smoke),
  });
  const res = await fetch(`${server}/runtime-health/deployments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    console.log(`::warning::report-deployment: the server answered ${res.status}; ledger not written`);
    return;
  }
  console.log(`report-deployment: ${body.status} recorded for ${body.release.slice(0, 9)}`);
}

main().catch((error) => {
  console.log(`::warning::report-deployment: ${error.message}; ledger not written`);
});
