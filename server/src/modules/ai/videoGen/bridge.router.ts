import express, { Router, type Request, type Response } from 'express';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import type { IVideoDevice } from './device.model';
import { deviceService, gateReasons } from './device.service';
import type { IVideoJob } from './job.model';
import { completeJob, failJob, goneReason, heldJob, leaseNext, openUpload, reportProgress, toolCall } from './job.service';
import { record } from './videoGen.shared';

/**
 * The GPU bridge's side, under `/video-gen/bridge`. Every call is made BY the
 * bridge to this server, over HTTPS, so the marketer's computer opens no port.
 *
 *   POST pair                 { code, name, version } → { device_id, secret }
 *   POST sync                 { version, hardware, comfy } → { job | null, reasons }
 *                             held open for a while when there is nothing to do
 *   POST jobs/:id/progress    { phase, step, steps, queue_position, preview } → { cancel }
 *   POST jobs/:id/upload      { file_name } → { upload_id, upload_url }
 *   POST jobs/:id/complete    { upload_id, render_ms }
 *   POST jobs/:id/fail        { code, message }
 *   POST unpair               removes this computer
 *
 * A job that is not this computer's any more answers 410 with why: CANCELLED
 * (stop it), REQUEUED (it will come back) or DONE.
 *
 * The credential is the secret the bridge was given when it paired, sent with
 * its device id. A wrong one and a removed computer both answer 401, which
 * tells the bridge to ask for a new pairing code instead of retrying forever.
 */

/** How long a sync with nothing to do is held, well inside the proxy's own limit. */
const HOLD_MS = 20_000;
const LOOK_EVERY_MS = 1500;

type Body = Record<string, unknown>;

const bodyOf = (req: Request): Body => record(req.body);
const param = (req: Request, name: string): string => {
  const raw = req.params[name];
  return Array.isArray(raw) ? raw[0] : raw;
};
const bearer = (req: Request): string => {
  const header = req.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
};
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Run one step and answer JSON: a refusal is a 400 with its reason, anything else a logged 500 the bridge retries. */
function answering(name: string, run: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response) => {
    run(req, res)
      .then((body) => {
        if (!res.headersSent) res.json(body ?? { ok: true });
      })
      .catch((error: unknown) => {
        if (res.headersSent) return;
        if (error instanceof GraphQLError) {
          res.status(400).json({ message: error.message, code: String(error.extensions.code ?? 'BAD_REQUEST') });
          return;
        }
        logs.server.error('video-gen', `bridge.${name}`, { error });
        res.status(500).json({ message: 'The server could not finish that step. Try again.' });
      });
  };
}

async function deviceOf(req: Request): Promise<IVideoDevice | null> {
  return deviceService.authenticate(req.get('x-device-id') ?? '', bearer(req));
}

const unknownDevice = (res: Response) => {
  res.status(401).json({ message: 'This computer is not paired. Pair it again from Video Generation.' });
};

const asDevice = (name: string, run: (device: IVideoDevice, req: Request, res: Response) => Promise<unknown>) =>
  answering(name, async (req, res) => {
    const device = await deviceOf(req);
    return device ? run(device, req, res) : unknownDevice(res);
  });

/** A step on a job this computer holds. One it no longer holds answers `gone`, so the bridge drops it. */
const onJob = (name: string, run: (job: IVideoJob, device: IVideoDevice, body: Body) => Promise<unknown>) =>
  answering(name, async (req, res) => {
    const device = await deviceOf(req);
    if (!device) return unknownDevice(res);
    const job = await heldJob(device, param(req, 'id'));
    if (!job) {
      const reason = await goneReason(device, param(req, 'id'));
      res.status(410).json({ message: 'This clip is no longer waiting for this computer.', reason, cancel: reason === 'CANCELLED' });
      return undefined;
    }
    return run(job, device, bodyOf(req));
  });

/** The next job, looked for until there is one, the bridge hangs up, or the hold is over. */
async function nextJob(device: IVideoDevice, res: Response): Promise<IVideoJob | null> {
  const until = Date.now() + HOLD_MS;
  let gone = false;
  // The response, not the request: a request closes as soon as its body has been read.
  res.on('close', () => {
    gone = true;
  });
  for (;;) {
    const job = await leaseNext(device);
    if (job || gone || Date.now() + LOOK_EVERY_MS > until) return job;
    await wait(LOOK_EVERY_MS);
  }
}

async function sync(device: IVideoDevice, req: Request, res: Response) {
  const heard = await deviceService.heard(device, bodyOf(req));
  const reasons = gateReasons(heard);
  // A computer that cannot render is answered at once: holding it would hide the fix it just made.
  const job = reasons.length === 0 && bodyOf(req).busy !== true ? await nextJob(heard, res) : null;
  return { job: job ? await toolCall(job) : null, reasons };
}

export function buildVideoBridgeRouter(): Router {
  const router = Router();
  router.use(express.json({ limit: '512kb' }));
  router.post(
    '/pair',
    answering('pair', async (req, res) => {
      const paired = await deviceService.pair(bodyOf(req));
      if (!paired) res.status(404).json({ message: 'That code is wrong, used or out of date. Get a new one from Video Generation.' });
      return paired;
    })
  );
  router.post('/sync', asDevice('sync', sync));
  router.post('/unpair', asDevice('unpair', (device) => deviceService.forget(device)));
  router.post('/jobs/:id/progress', onJob('progress', (job, _device, body) => reportProgress(job, body)));
  router.post('/jobs/:id/upload', onJob('upload', (job, _device, body) => openUpload(job, body.file_name)));
  router.post('/jobs/:id/complete', onJob('complete', (job, device, body) => completeJob(job, device, body)));
  router.post('/jobs/:id/fail', onJob('fail', (job, _device, body) => failJob(job, body)));
  return router;
}
