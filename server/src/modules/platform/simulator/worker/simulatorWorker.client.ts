import { GraphQLError } from 'graphql';
import type { Readable } from 'node:stream';
import { Readable as NodeReadable } from 'node:stream';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { describeFetchFailure } from '@utils/outboundFetch';

/**
 * The only code that talks to the worker containers (the `simulator/`
 * workspace): one opens browsers, one renders videos. Both live on a private
 * Docker network and answer nobody without the shared secret. A stack where
 * they are not running still boots; the simulator then says it is not connected.
 */

export type WorkerKind = 'browser' | 'render';

const URL_KEYS: Record<WorkerKind, string> = { browser: 'SIMULATOR_BROWSER_URL', render: 'SIMULATOR_RENDER_URL' };
const TIMEOUT_MS = 30_000;

const unavailable = () =>
  new GraphQLError('The simulator is not connected to this server.', { extensions: { code: 'SERVICE_UNAVAILABLE' } });

/** A refusal the worker gave, with its own code. */
export class WorkerRefusal extends GraphQLError {
  readonly workerCode: string;

  constructor(code: string, message: string, status: number) {
    super(message, { extensions: { code: graphqlCode(code, status), worker_code: code } });
    this.workerCode = code;
  }
}

const CODES: Readonly<Record<number, string>> = { 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 410: 'CONFLICT', 422: 'BAD_USER_INPUT', 429: 'RATE_LIMITED' };

function graphqlCode(code: string, status: number): string {
  if (code === 'AT_CAPACITY') return 'CONFLICT';
  return CODES[status] ?? 'BAD_GATEWAY';
}

async function target(kind: WorkerKind): Promise<{ base: string; secret: string }> {
  const [base, secret] = await Promise.all([getRuntimeEnvValue(URL_KEYS[kind]), getRuntimeEnvValue('SIMULATOR_SECRET')]);
  if (!base || !secret) throw unavailable();
  return { base: base.replace(/\/+$/, ''), secret };
}

export async function isWorkerConfigured(kind: WorkerKind): Promise<boolean> {
  return target(kind)
    .then(() => true)
    .catch(() => false);
}

interface CallOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  stream?: Readable;
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** One request; the open response, or an error that names no address. */
export async function workerFetch(kind: WorkerKind, path: string, options: CallOptions = {}): Promise<Response> {
  const { base, secret } = await target(kind);
  const headers: Record<string, string> = { authorization: `Bearer ${secret}` };
  const init: RequestInit & { duplex?: 'half' } = { method: options.method ?? 'GET', headers, signal: options.signal ?? AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS) };
  if (options.stream) {
    init.body = NodeReadable.toWeb(options.stream) as unknown as RequestInit['body'];
    init.duplex = 'half';
  } else if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, init);
  } catch (error) {
    logs.server.warn('simulator', 'worker', { kind, reason: describeFetchFailure(error) ?? (error as Error).name });
    throw new GraphQLError('The simulator did not answer. Try again in a moment.', { extensions: { code: 'BAD_GATEWAY' } });
  }
  if (response.ok) return response;
  const answer = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  throw new WorkerRefusal(answer?.error?.code ?? 'WORKER_ERROR', answer?.error?.message ?? 'The simulator refused the request.', response.status);
}

export async function workerJson<T>(kind: WorkerKind, path: string, options: CallOptions = {}): Promise<T> {
  const response = await workerFetch(kind, path, options);
  return (await response.json()) as T;
}

export async function workerBytes(kind: WorkerKind, path: string, options: CallOptions = {}): Promise<Buffer> {
  const response = await workerFetch(kind, path, options);
  return Buffer.from(await response.arrayBuffer());
}

/** The worker no longer knows this session, recording or render. */
export const isGone = (error: unknown): boolean => error instanceof WorkerRefusal && (error.workerCode === 'NOT_FOUND' || error.workerCode === 'SESSION_CLOSED');
