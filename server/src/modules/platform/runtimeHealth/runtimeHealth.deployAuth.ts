import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The deploy workflow's credential for the deployment ledger.
 *
 * Nothing is stored: the token is HMAC-SHA256('duncit-deploy-report-v1') keyed
 * by this server's JWT_SECRET, which the workflow already holds and derives the
 * same value from — the scheme SIMULATOR_SECRET uses in deploy.yml. A server
 * with no JWT_SECRET accepts no token at all (never a dev fallback here).
 */
export const DEPLOY_REPORT_LABEL = 'duncit-deploy-report-v1';

export function deployReportToken(secret: string): string {
  return createHmac('sha256', secret).update(DEPLOY_REPORT_LABEL).digest('hex');
}

/** Whether `Authorization: Bearer <token>` carries this server's deploy token. */
export function isDeployReportAuthorized(header: string | undefined): boolean {
  const secret = process.env.JWT_SECRET;
  if (!secret || !header?.startsWith('Bearer ')) return false;
  const given = Buffer.from(header.slice('Bearer '.length).trim());
  const expected = Buffer.from(deployReportToken(secret));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
