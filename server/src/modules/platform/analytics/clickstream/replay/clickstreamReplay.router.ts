import express, { Router, type Request, type Response } from 'express';
import type { ZodType } from 'zod';
import { buildContext } from '@context';
import { logs } from '@observability/log';
import { ingestRecordingBatch, recordingBatchInput } from './clickstreamRecording.ingest';
import { ingestReplayChunk, replayChunkInput } from './clickstreamReplay.ingest';

/**
 * The apps' upload doors for session replay chunks and screen-recording
 * frames — plain HTTP rather than GraphQL because a chunk is up to half a
 * megabyte. Identity, device and consent come from the same headers as every
 * GraphQL call (buildContext), never from the body.
 *
 * Always answers 200 with what happened, so an app learns to stop (a switch
 * went off, a limit was reached) instead of retrying; a body that is not one
 * of these shapes is a 400. Never blocks the app: a failure here is logged and
 * the app carries on.
 */

const REPLAY_LIMIT = '1.5mb';
const RECORDING_LIMIT = '6mb';

function handler<T>(schema: ZodType<T>, ingest: (ctx: Awaited<ReturnType<typeof buildContext>>, input: T) => Promise<unknown>, operation: string) {
  return async (req: Request, res: Response) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'INVALID', message: parsed.error.issues[0]?.message ?? 'Invalid body' });
      return;
    }
    try {
      const ctx = await buildContext({ req, res });
      res.set('Cache-Control', 'no-store').json(await ingest(ctx, parsed.data));
    } catch (error) {
      logs.server.error('clickstream', operation, { error, msg: `${operation} failed` });
      if (!res.headersSent) res.status(500).json({ error: 'FAILED' });
    }
  };
}

export function buildClickstreamRouter(): Router {
  const router = Router();
  router.post('/replay', express.json({ limit: REPLAY_LIMIT }), handler(replayChunkInput, ingestReplayChunk, 'replayChunk'));
  router.post('/recording', express.json({ limit: RECORDING_LIMIT }), handler(recordingBatchInput, ingestRecordingBatch, 'recordingBatch'));
  return router;
}
