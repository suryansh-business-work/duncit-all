import express, { Router, type RequestHandler } from 'express';
import { logs } from '@observability/log';
import { z } from 'zod';
import { isDeployReportAuthorized } from './runtimeHealth.deployAuth';
import { latestDeployment, recordDeployment } from './runtimeHealth.deployments';
import { deploymentReportSchema } from './runtimeHealth.validation';

/**
 * /runtime-health — the deploy workflow's door into the deployment ledger.
 *
 *   POST /runtime-health/deployments         record a run's state (idempotent per run_id)
 *   GET  /runtime-health/deployments/latest  the newest run here, snake_case (the production promotion gate)
 *
 * Both take `Authorization: Bearer <deploy token>` (runtimeHealth.deployAuth),
 * checked before the body is even read. People read the ledger through the
 * TECH_MANAGER-gated GraphQL instead.
 */
export function buildRuntimeHealthRouter(): Router {
  const router = Router();

  const requireDeployToken: RequestHandler = (req, res, next) => {
    if (!isDeployReportAuthorized(req.get('authorization'))) {
      res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
      return;
    }
    next();
  };

  router.post('/deployments', requireDeployToken, express.json({ limit: '16kb' }), async (req, res) => {
    const parsed = deploymentReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'INVALID_BODY', message: z.prettifyError(parsed.error) });
      return;
    }
    const deployment = await recordDeployment(parsed.data);
    const level = deployment.status === 'FAILED' || deployment.rolledBack ? 'warn' : 'info';
    logs.server[level]('runtimeHealth', 'deployment', {
      run_id: parsed.data.run_id,
      release: deployment.release,
      status: deployment.status,
      services: deployment.services.join(','),
    });
    res.status(200).json({ ok: true, deployment });
  });

  // The bare snake_case record the promotion gate parses; 404 until a run has reported.
  router.get('/deployments/latest', requireDeployToken, async (_req, res) => {
    const deployment = await latestDeployment();
    if (!deployment) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return;
    }
    res.status(200).json(deployment);
  });

  return router;
}
