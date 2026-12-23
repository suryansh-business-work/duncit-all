import { createHash, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import type { z } from 'zod';
import { WorkerError } from '../errors.ts';
import { errorName, log } from '../log.ts';

/**
 * A very small HTTP server for one client: the API server, over a private
 * Docker network, with the shared secret on every request. There is no CORS, no
 * cookie and no page here, and nothing answers without the secret but /health.
 */

export interface AppRequest {
  params: Readonly<Record<string, string>>;
  raw: http.IncomingMessage;
  res: http.ServerResponse;
}

/** A JSON answer with a status other than 200. */
export class Reply {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    this.status = status;
    this.body = body;
  }
}

/** What a handler returns is the JSON answer; `undefined` means it answered itself. */
export type Handler = (request: AppRequest) => unknown;

export interface Route {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  handler: Handler;
  open?: boolean;
}

const MAX_BODY_BYTES = 64 * 1024;

interface Compiled extends Route {
  parts: string[];
}

const split = (path: string): string[] => path.split('/').filter(Boolean);

function match(route: Compiled, method: string, parts: readonly string[]): Record<string, string> | null {
  if (route.method !== method || route.parts.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (const [index, part] of route.parts.entries()) {
    const given = String(parts[index]);
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(given);
    else if (part !== given) return null;
  }
  return params;
}

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/** Constant-time: both sides are hashed to the same length first. */
export function authorized(header: string | undefined, secret: string): boolean {
  const given = /^Bearer (.+)$/.exec(header ?? '')?.[1];
  return given !== undefined && timingSafeEqual(digest(given), digest(secret));
}

/** The request's JSON, checked against what the route expects. */
export async function readJson<T>(request: AppRequest, schema: z.ZodType<T>): Promise<T> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.raw as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new WorkerError('BODY_TOO_LARGE', 'The request is too large', 413);
    chunks.push(chunk);
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw new WorkerError('INVALID_JSON', 'The request is not JSON');
  }
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;
  // Where it is wrong, never what it was.
  const fields = parsed.error.issues.slice(0, 10).map((issue) => ({ path: issue.path.join('.') || 'body', message: issue.message }));
  throw new WorkerError('INVALID_REQUEST', fields.map((field) => `${field.path}: ${field.message}`).join('; '), 400, fields);
}

export function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), 'cache-control': 'no-store' });
  res.end(text);
}

function sendError(res: http.ServerResponse, error: unknown): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  if (error instanceof WorkerError) {
    const fields = error.fields.length > 0 ? { fields: error.fields } : {};
    sendJson(res, error.status, { error: { code: error.code, message: error.message, ...fields } });
    return;
  }
  log.warn('http.error', { name: errorName(error) });
  sendJson(res, 500, { error: { code: 'INTERNAL', message: 'The meeting worker failed' } });
}

export function createApp(routes: readonly Route[], secret: string): http.Server {
  const compiled: Compiled[] = routes.map((route) => ({ ...route, parts: split(route.path) }));

  const handle = async (raw: http.IncomingMessage, res: http.ServerResponse): Promise<void> => {
    const url = new URL(String(raw.url), 'http://worker');
    const parts = split(url.pathname);
    for (const route of compiled) {
      const params = match(route, String(raw.method), parts);
      if (!params) continue;
      if (!route.open && !authorized(raw.headers.authorization, secret)) throw new WorkerError('UNAUTHORIZED', 'Not allowed', 401);
      const answer = await route.handler({ params, raw, res });
      if (answer instanceof Reply) sendJson(res, answer.status, answer.body);
      else if (answer !== undefined) sendJson(res, 200, answer);
      return;
    }
    throw new WorkerError('NO_ROUTE', 'There is nothing here', 404);
  };

  return http.createServer((raw, res) => {
    handle(raw, res).catch((error: unknown) => sendError(res, error));
  });
}
