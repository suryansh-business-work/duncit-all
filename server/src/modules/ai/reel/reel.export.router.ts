import express, { Router, type Request, type Response } from 'express';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import type { IReelExport } from './reel.export.model';
import { runnerComplete, runnerExport, runnerFail, runnerJob, runnerProgress, runnerUpload } from './reel.export.cloud';

/**
 * The cloud renderer's side of an export, under `/reels/render/<export id>/…`:
 *
 *   GET  job        the reel to render (spec, assets, options); marks it RENDERING
 *   POST progress   { progress, run_url, duration_ms } — also the heartbeat
 *   POST upload     { size_bytes } → { upload_url, ticket } for the finished MP4
 *   POST complete   the file is on /upload: measure it, mark READY
 *   POST fail       { error, network } — the render stopped; `network: true` allows one re-dispatch
 *
 * The only credential is the one-time token the export was dispatched with,
 * as `Authorization: Bearer <token>` (see `reel.export.cloud.ts`). A wrong,
 * expired or used-up token, and an export that is no longer going, all answer
 * the same 404, so a guess learns nothing.
 */

type Body = Record<string, unknown>;
type Handler = (doc: IReelExport, body: Body) => Promise<unknown>;

const bearer = (req: Request): string => {
  const header = req.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
};

const idOf = (req: Request): string => {
  const raw = req.params.id;
  return Array.isArray(raw) ? raw[0] : raw;
};

const bodyOf = (req: Request): Body => (typeof req.body === 'object' && req.body !== null ? (req.body as Body) : {});

/** Authenticate the runner, run the step, answer JSON. A refusal is a 400 with its reason; anything else a logged 500. */
function runnerRoute(name: string, handler: Handler) {
  return (req: Request, res: Response) => {
    const run = async () => {
      const doc = await runnerExport(idOf(req), bearer(req));
      if (!doc) {
        res.status(404).json({ message: 'No export is waiting for this runner.' });
        return;
      }
      res.json((await handler(doc, bodyOf(req))) ?? { ok: true });
    };
    run().catch((error: unknown) => {
      if (error instanceof GraphQLError) {
        res.status(400).json({ message: error.message, code: String(error.extensions.code ?? 'BAD_REQUEST') });
        return;
      }
      logs.server.error('reel', `render.${name}`, { error });
      res.status(500).json({ message: 'The server could not finish that step.' });
    });
  };
}

export function buildReelRenderRouter(): Router {
  const router = Router();
  router.use(express.json({ limit: '16kb' }));
  router.get('/:id/job', runnerRoute('job', (doc) => runnerJob(doc)));
  router.post(
    '/:id/progress',
    runnerRoute('progress', (doc, body) => runnerProgress(doc, body))
  );
  router.post(
    '/:id/upload',
    runnerRoute('upload', (doc, body) => runnerUpload(doc, typeof body.size_bytes === 'number' ? body.size_bytes : Number.NaN))
  );
  router.post('/:id/complete', runnerRoute('complete', (doc) => runnerComplete(doc)));
  router.post('/:id/fail', runnerRoute('fail', (doc, body) => runnerFail(doc, body.error, body.network === true)));
  return router;
}
