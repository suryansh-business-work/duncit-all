import { z } from 'zod';
import { loginSchema, login, verifyIdentity } from '../auth/login.ts';
import { runSteps, stepSchema } from '../browser/actions.ts';
import { applyInput, inputSchema } from '../browser/input.ts';
import type { SessionManager } from '../browser/manager.ts';
import { SENSITIVE_FIELDS } from '../browser/pageGuard.ts';
import { safeText } from '../browser/redact.ts';
import type { BrowserSession } from '../browser/session.ts';
import { NETWORK_PROFILES, sessionSpecSchema } from '../browser/spec.ts';
import { conflict } from '../errors.ts';
import { recordingSpecSchema } from '../recording/recorder.ts';
import { readJson, type AppRequest, type Route } from './app.ts';
import { sendFile, streamFrames } from './files.ts';

/** Everything the API server may ask of a browser. */

const actorSchema = z.enum(['HUMAN', 'AI', 'SYSTEM']).default('HUMAN');
const stepsSchema = z.object({ actor: actorSchema, steps: z.array(stepSchema).min(1).max(40) });
const inputsSchema = z.object({ events: z.array(inputSchema).min(1).max(60) });
const closeSchema = z.object({ reason: z.string().regex(/^[A-Z_]{2,40}$/).default('REQUESTED') });
const markerSchema = z.object({ label: z.string().trim().min(1).max(80) });
const pauseSchema = z.object({ reason: z.string().regex(/^[A-Z_]{2,40}$/).default('REQUESTED') });
const networkSchema = z.object({ profile: z.enum(NETWORK_PROFILES) });
const identitySchema = loginSchema.pick({ storage_key: true, graphql_url: true });

const MAX_SNAPSHOT = 24_000;
const MAX_EVENTS = 500;
const VIEW_FPS = 12;

/** A picture or a page description may only leave while the privacy guard answers for the page. */
function requireGuard(session: BrowserSession): void {
  if (!session.guarded) throw conflict('PRIVACY_GUARD', 'The privacy guard is not ready on this page yet');
}

async function snapshotOf(session: BrowserSession): Promise<{ url: string; title: string; snapshot: string; truncated: boolean }> {
  requireGuard(session);
  const tree = await session.page.ariaSnapshot({ mode: 'ai', timeout: 10_000 });
  const { url, title } = await session.info();
  const text = tree.slice(0, MAX_SNAPSHOT);
  return { url, title, snapshot: text.split('\n').map((line) => safeText(line, 400)).join('\n'), truncated: tree.length > MAX_SNAPSHOT };
}

async function screenshotOf(session: BrowserSession, query: URLSearchParams): Promise<Buffer> {
  requireGuard(session);
  return session.page.screenshot({
    type: 'jpeg',
    quality: 82,
    scale: query.get('scale') === 'device' ? 'device' : 'css',
    fullPage: query.get('full') === 'true',
    mask: [session.page.locator(SENSITIVE_FIELDS)],
    maskColor: '#3a3a3a',
    timeout: 15_000,
  });
}

const count = (raw: string | null, fallback: number, max: number): number => {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? Math.min(value, max) : fallback;
};

export function browserRoutes(manager: SessionManager): Route[] {
  const sessionOf = (request: AppRequest): BrowserSession => manager.get(String(request.params.id));

  return [
    {
      method: 'POST',
      path: '/sessions',
      handler: async (request) => (await manager.open(await readJson(request, sessionSpecSchema))).info(),
    },
    { method: 'GET', path: '/sessions', handler: async () => ({ sessions: await Promise.all(manager.list().map((session) => session.info())) }) },
    { method: 'GET', path: '/sessions/:id', handler: (request) => sessionOf(request).info() },
    {
      method: 'DELETE',
      path: '/sessions/:id',
      handler: async (request) => {
        const { reason } = await readJson(request, closeSchema);
        await manager.close(String(request.params.id), reason);
        return { closed: true };
      },
    },
    {
      method: 'POST',
      path: '/sessions/:id/login',
      handler: async (request) => login(sessionOf(request), await readJson(request, loginSchema)),
    },
    {
      method: 'POST',
      path: '/sessions/:id/identity',
      handler: async (request) => ({ identity: await verifyIdentity(sessionOf(request), await readJson(request, identitySchema)) }),
    },
    {
      method: 'POST',
      path: '/sessions/:id/steps',
      handler: async (request) => {
        const session = sessionOf(request);
        const { actor, steps } = await readJson(request, stepsSchema);
        session.touch(actor);
        const results = await runSteps(session, steps, (file) => manager.fileOf(session.id, file));
        session.touch(actor);
        return { results, info: await session.info() };
      },
    },
    {
      method: 'POST',
      path: '/sessions/:id/input',
      handler: async (request) => {
        const session = sessionOf(request);
        const { events } = await readJson(request, inputsSchema);
        session.touch('HUMAN');
        for (const event of events) await applyInput(session, event);
        return { applied: events.length };
      },
    },
    {
      method: 'POST',
      path: '/sessions/:id/network',
      handler: async (request) => {
        const session = sessionOf(request);
        const { profile } = await readJson(request, networkSchema);
        await session.applyNetwork(session.page, profile);
        return session.info();
      },
    },
    {
      method: 'POST',
      path: '/sessions/:id/files/:name',
      handler: async (request) => ({ file: await manager.addFile(String(request.params.id), String(request.params.name), request.raw) }),
    },
    { method: 'GET', path: '/sessions/:id/snapshot', handler: (request) => snapshotOf(sessionOf(request)) },
    {
      method: 'GET',
      path: '/sessions/:id/screenshot',
      handler: async (request) => {
        const image = await screenshotOf(sessionOf(request), request.query);
        request.res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': image.length, 'cache-control': 'no-store' });
        request.res.end(image);
      },
    },
    {
      method: 'GET',
      path: '/sessions/:id/events',
      handler: (request) => {
        const session = sessionOf(request);
        const after = count(request.query.get('after'), 0, Number.MAX_SAFE_INTEGER);
        return { events: session.events.after(after, count(request.query.get('limit'), MAX_EVENTS, MAX_EVENTS)), last: session.events.last };
      },
    },
    {
      method: 'GET',
      path: '/sessions/:id/frames',
      handler: (request) => streamFrames(request.res, sessionOf(request).capture, count(request.query.get('fps'), VIEW_FPS, 30)),
    },
    {
      method: 'POST',
      path: '/sessions/:id/recordings',
      handler: async (request) => {
        const spec = await readJson(request, recordingSpecSchema);
        return manager.record(String(request.params.id), spec);
      },
    },
    { method: 'GET', path: '/recordings/:id', handler: (request) => manager.recording(String(request.params.id)).info() },
    {
      method: 'POST',
      path: '/recordings/:id/pause',
      handler: async (request) => {
        const recorder = manager.recording(String(request.params.id));
        await recorder.pause((await readJson(request, pauseSchema)).reason);
        return recorder.info();
      },
    },
    {
      method: 'POST',
      path: '/recordings/:id/resume',
      handler: (request) => {
        const recorder = manager.recording(String(request.params.id));
        recorder.resume();
        return recorder.info();
      },
    },
    {
      method: 'POST',
      path: '/recordings/:id/markers',
      handler: async (request) => manager.recording(String(request.params.id)).marker((await readJson(request, markerSchema)).label),
    },
    { method: 'POST', path: '/recordings/:id/stop', handler: (request) => manager.recording(String(request.params.id)).stop() },
    {
      method: 'GET',
      path: '/recordings/:id/file',
      handler: (request) => sendFile(request.res, manager.recording(String(request.params.id)).file, 'video/mp4'),
    },
    {
      method: 'GET',
      path: '/recordings/:id/poster',
      handler: (request) => sendFile(request.res, manager.recording(String(request.params.id)).poster, 'image/jpeg'),
    },
    {
      method: 'DELETE',
      path: '/recordings/:id',
      handler: async (request) => {
        await manager.dropRecording(String(request.params.id));
        return { deleted: true };
      },
    },
  ];
}
