/**
 * The meeting worker (services/meeting-worker): a container beside the API server
 * with Chromium, PulseAudio and FFmpeg, reachable only from it. Its address and
 * key come from the Tech portal, or from the deploy's compose when Tech leaves
 * them blank (MEETING_WORKER_URL, MEETING_WORKER_SECRET).
 */
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';

export type WorkerState = 'LAUNCHING' | 'JOINING' | 'WAITING_ADMISSION' | 'IN_MEETING' | 'LEFT' | 'FAILED';

export interface WorkerSegment {
  index: number;
  seconds: number;
  bytes: number;
  ready: boolean;
}

export interface WorkerSession {
  id: string;
  state: WorkerState;
  reason_code: string | null;
  reason: string | null;
  participants: number | null;
  started_at: string | null;
  admitted_at: string | null;
  ended_at: string | null;
  recorded_seconds: number;
  segments: WorkerSegment[];
}

export interface WorkerLoad {
  active: number;
  max: number;
  cpu_percent: number | null;
  memory_percent: number | null;
  disk_free_gb: number | null;
}

export interface StartSession {
  id: string;
  meeting_url: string;
  display_name: string;
  max_minutes: number;
  segment_seconds: number;
  alone_minutes: number;
  consent_message: string;
  /** The meeting time: admission and the wait for a first person count from it. */
  starts_at: string;
  wait_minutes: number;
  admission_timeout_seconds: number;
  silence_minutes: number;
  silence_warning_minutes: number;
  silence_message: string;
}

/** Whether the bot's Google account is still signed in, as the worker last saw it. */
export interface WorkerLogin {
  state: 'SIGNED_IN' | 'LOGIN_REQUIRED' | 'VERIFICATION_REQUIRED' | 'UNKNOWN';
  checked_at: string | null;
}

/** The worker said no, with its own code (AT_CAPACITY, DISK_FULL, DUPLICATE, NOT_FOUND, NOT_READY, UNREACHABLE…). */
export class WorkerRefusal extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'WorkerRefusal';
  }
}

const TIMEOUT_MS = 20_000;
/** A console asking "may I send the bot?" must not hang on a worker that does not answer. */
const READY_TIMEOUT_MS = 3_000;
/** The sign-in check opens a Google page in the bot's browser. */
const LOGIN_CHECK_TIMEOUT_MS = 60_000;

async function endpoint(): Promise<{ url: string; secret: string } | null> {
  const [url, secret] = await Promise.all([getRuntimeEnvValue('MEETING_WORKER_URL'), getRuntimeEnvValue('MEETING_WORKER_SECRET')]);
  return url && secret ? { url: url.replace(/\/+$/, ''), secret } : null;
}

export const isWorkerConfigured = async (): Promise<boolean> => (await endpoint()) !== null;

async function call(path: string, init: RequestInit = {}, timeoutMs = TIMEOUT_MS): Promise<Response> {
  const target = await endpoint();
  if (!target) throw new WorkerRefusal('NOT_CONFIGURED', 'The meeting worker is not set up: add MEETING_WORKER_URL and MEETING_WORKER_SECRET in Tech › Environment.', 503);
  let res: Response;
  try {
    res = await fetch(`${target.url}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${target.secret}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new WorkerRefusal('UNREACHABLE', `The meeting worker did not answer: ${(error as Error).message}`, 503);
  }
  if (res.ok) return res;
  const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
  throw new WorkerRefusal(body.code ?? `HTTP_${res.status}`, body.message ?? `The meeting worker answered ${res.status}.`, res.status);
}

const json = async <T>(path: string, init?: RequestInit, timeoutMs?: number): Promise<T> => (await (await call(path, init, timeoutMs)).json()) as T;

export const meetingWorker = {
  load: (timeoutMs?: number) => json<WorkerLoad>('/load', undefined, timeoutMs),
  login: (timeoutMs?: number) => json<WorkerLogin>('/login', undefined, timeoutMs),
  checkLogin: () => json<WorkerLogin>('/login/check', { method: 'POST' }, LOGIN_CHECK_TIMEOUT_MS),
  start: (input: StartSession) => json<WorkerSession>('/sessions', { method: 'POST', body: JSON.stringify(input) }),
  session: (id: string) => json<WorkerSession>(`/sessions/${encodeURIComponent(id)}`),
  leave: (id: string) => json<WorkerSession>(`/sessions/${encodeURIComponent(id)}/leave`, { method: 'POST' }),
  async segment(id: string, index: number): Promise<Buffer> {
    const res = await call(`/sessions/${encodeURIComponent(id)}/segments/${index}`);
    return Buffer.from(await res.arrayBuffer());
  },
  async dropSegment(id: string, index: number): Promise<void> {
    await call(`/sessions/${encodeURIComponent(id)}/segments/${index}`, { method: 'DELETE' });
  },
  async close(id: string): Promise<void> {
    await call(`/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};

/**
 * Why the bot cannot be sent anywhere right now, in plain words, or '' when the worker
 * is set up and answering. A busy or paused worker is not a reason: those only delay a join.
 */
export async function workerUnavailableReason(): Promise<string> {
  if (!(await isWorkerConfigured())) return 'The meeting worker is not set up yet. Ask Tech to set it up.';
  try {
    await meetingWorker.load(READY_TIMEOUT_MS);
    return '';
  } catch (error) {
    logs.server.warn('notetaker', 'worker-not-ready', { error });
    return 'The meeting worker is not answering right now. Try again in a few minutes.';
  }
}
