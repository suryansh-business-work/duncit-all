import express, { Router, type Request, type Response } from 'express';
import { GraphQLError } from 'graphql';
import { resolveAuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { allowMinute } from '@modules/ai/intel/chat/intel.limits';
import { logs } from '@observability/log';
import { SPEECH_ADMIN_ROLES, WHISPER_MODELS, type SpeechErrorCode } from '../speech.constants';
import { SpeechFailure } from '../speech.types';
import { hearLive, LIVE_MAX_BYTES } from './speech.live';

/**
 * POST /speech/live/:model?language=hi   raw 16 kHz 16-bit mono sound → what the model heard
 *
 * Plain HTTP because the body is binary. Same bearer token and roles as the
 * GraphQL that runs the engine, and a limit per person: a test of every model at
 * once sends a piece per model every second or two.
 */

const PER_MINUTE = 300;
const SOUND = 'application/octet-stream';

const STATUS: Partial<Record<SpeechErrorCode, number>> = { PROVIDER_REJECTED: 409, QUEUE_FULL: 429, PROVIDER_UNAVAILABLE: 503, TIMED_OUT: 504 };

const refuse = (res: Response, status: number, error: string, message: string) => res.status(status).json({ error, message });

/** Checked before the sound is read, so a stranger's upload is never taken in. */
async function gate(req: Request, res: Response, next: express.NextFunction): Promise<void> {
  try {
    const user = await resolveAuthUser(req.get('authorization') ?? null);
    if (!user) {
      refuse(res, 401, 'UNAUTHENTICATED', 'Sign in again.');
      return;
    }
    if (!hasRole(user, SPEECH_ADMIN_ROLES)) {
      refuse(res, 403, 'FORBIDDEN', 'Access Denied');
      return;
    }
    if (!allowMinute(`speech-live:${user.id}`, PER_MINUTE)) {
      refuse(res, 429, 'RATE_LIMIT', 'Too many requests. Wait a moment.');
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}

function failed(error: unknown, res: Response): void {
  if (error instanceof SpeechFailure) {
    refuse(res, STATUS[error.code] ?? 502, error.code, error.message);
    return;
  }
  if (error instanceof GraphQLError) {
    refuse(res, 400, 'BAD_USER_INPUT', error.message);
    return;
  }
  logs.server.error('speech', 'live', { error });
  refuse(res, 500, 'INTERNAL', 'The test could not be run.');
}

async function live(req: Request, res: Response): Promise<void> {
  const model = WHISPER_MODELS.find((name) => name === req.params.model);
  if (!model) {
    refuse(res, 400, 'BAD_USER_INPUT', `model must be one of ${WHISPER_MODELS.join(', ')}.`);
    return;
  }
  if (!Buffer.isBuffer(req.body) || req.body.byteLength === 0) {
    refuse(res, 415, 'UNSUPPORTED_MEDIA', `Send the sound as ${SOUND}.`);
    return;
  }
  try {
    const language = typeof req.query.language === 'string' ? req.query.language : 'auto';
    res.set('Cache-Control', 'no-store').json(await hearLive(model, req.body, language));
  } catch (error) {
    failed(error, res);
  }
}

export function buildSpeechLiveRouter(): Router {
  const router = Router();
  router.post('/live/:model', gate, express.raw({ type: SOUND, limit: LIVE_MAX_BYTES }), live);
  return router;
}
