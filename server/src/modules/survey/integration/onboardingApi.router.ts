import express, { Router, type Request, type Response } from 'express';
import cors from 'cors';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { requireApiKey, type ApiKeyedRequest } from '@middleware/apiKey';
import { logs } from '@observability/log';
import { ONBOARDING_API_BASE, ONBOARDING_API_CATALOGUE, type ApiEndpoint } from './onboardingApi.catalog';
import { ONBOARDING_API_HANDLERS } from './onboardingApi.handlers';
import { OnboardingIntegrationModel, OnboardingRateWindowModel, type IOnboardingIntegration } from './onboardingIntegration.model';
import { logIntegration, newCorrelationId } from './onboardingLog';

/**
 * The Onboarding REST API (v1) for partner integrations. Every endpoint is a
 * row of the catalogue, guarded by an API key carrying that row's scope. A key
 * issued for an onboarding integration also obeys that integration's switch
 * and per-minute limit. Applicant data needs the applicant's own email code on
 * top of the key, so a leaked key alone cannot read or move anyone's meeting.
 */

const ERROR_STATUS: Record<string, number> = {
  BAD_USER_INPUT: 400,
  BAD_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TOO_MANY_REQUESTS: 429,
  SERVICE_UNAVAILABLE: 503,
};

function statusOf(error: unknown): { status: number; message: string } {
  if (error instanceof GraphQLError) {
    return { status: ERROR_STATUS[String(error.extensions?.code)] ?? 400, message: error.message };
  }
  return { status: 500, message: 'internal_error' };
}

/** The integration a key belongs to, when it was issued from Onboarding settings. */
async function integrationFor(apiKeyId: string): Promise<IOnboardingIntegration | null> {
  if (!Types.ObjectId.isValid(apiKeyId)) return null;
  return OnboardingIntegrationModel.findOne({ api_key_id: new Types.ObjectId(apiKeyId) }).lean();
}

/** One fixed one-minute window per integration. True when this request is inside the limit. */
export async function withinRateLimit(integration: Pick<IOnboardingIntegration, '_id' | 'rate_limit_per_minute'>, now = Date.now()): Promise<boolean> {
  const minute = Math.floor(now / 60_000);
  const row = await OnboardingRateWindowModel.findOneAndUpdate(
    { key: `${String(integration._id)}:${minute}` },
    { $inc: { count: 1 }, $setOnInsert: { expires_at: new Date((minute + 2) * 60_000) } },
    { upsert: true, new: true }
  ).lean();
  return (row?.count ?? 0) <= integration.rate_limit_per_minute;
}

async function stamp(integration: IOnboardingIntegration | null, ok: boolean, error: string): Promise<void> {
  if (!integration) return;
  const at = new Date();
  await OnboardingIntegrationModel.updateOne(
    { _id: integration._id },
    { $set: ok ? { last_success_at: at } : { last_failure_at: at, last_error: error.slice(0, 300) } }
  ).catch((err: unknown) => logs.server.warn('onboarding-api', 'stamp', { error: err }));
}

function handle(endpoint: ApiEndpoint) {
  return async (req: Request, res: Response) => {
    const started = Date.now();
    const correlation = newCorrelationId();
    res.set('x-correlation-id', correlation);
    const key = (req as ApiKeyedRequest).apiKey;
    const integration = key ? await integrationFor(key.id) : null;
    const args = (endpoint.method === 'GET' ? req.query : req.body) as Record<string, unknown>;
    const finish = async (status: number, body: unknown, error = '') => {
      res.status(status).json(body);
      await stamp(integration, status < 400, error);
      await logIntegration({
        kind: 'API_REQUEST',
        status: status < 400 ? 'SUCCESS' : 'FAILED',
        source: 'API',
        integration: integration?.key ?? `api_key:${key?.id ?? 'unknown'}`,
        event_type: `${endpoint.method} ${ONBOARDING_API_BASE}${endpoint.path}`,
        correlation_id: correlation,
        duration_ms: Date.now() - started,
        error,
        summary: `HTTP ${status}`,
        request: args,
        response: body,
      });
    };
    if (integration && !integration.enabled) return finish(403, { error: 'integration_disabled' }, 'Integration switched off');
    if (integration && !(await withinRateLimit(integration))) {
      res.set('Retry-After', '60');
      return finish(429, { error: 'rate_limited' }, 'Integration rate limit reached');
    }
    try {
      return await finish(200, await ONBOARDING_API_HANDLERS[endpoint.id](args ?? {}));
    } catch (error) {
      const { status, message } = statusOf(error);
      if (status === 500) logs.server.error('onboarding-api', endpoint.id, { error });
      return finish(status, { error: message, correlation_id: correlation }, message);
    }
  };
}

export function buildOnboardingApiRouter(): Router {
  const router = Router();
  router.use(cors());
  router.use(express.json({ limit: '128kb' }));
  router.get('/', (_req, res) =>
    res.json({ name: 'Duncit Onboarding API', version: 'v1', endpoints: ONBOARDING_API_CATALOGUE.map((row) => `${row.method} ${row.path}`) })
  );
  for (const endpoint of ONBOARDING_API_CATALOGUE) {
    const guard = requireApiKey(endpoint.scope);
    if (endpoint.method === 'GET') router.get(endpoint.path, guard, handle(endpoint));
    else router.post(endpoint.path, guard, handle(endpoint));
  }
  return router;
}
