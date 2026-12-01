import fs from 'node:fs';
import { Readable } from 'node:stream';
import { describeFetchFailure } from '@utils/outboundFetch';
import { SpeechFailure } from '../speech.types';
import type { SpeechErrorCode } from '../speech.constants';
import { whisperConfig, whisperMissing, type WhisperConfig } from './whisper.config';

/**
 * Talking to the Speech Intelligence container over the private network. The
 * container never fetches anything: recordings are streamed to it, and every
 * call carries the internal key.
 */

const SHORT_MS = 10_000;

/** The container's own refusal codes, as the codes a job keeps. */
const CODE_OF: Readonly<Record<string, SpeechErrorCode>> = {
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  DURATION_LIMIT: 'DURATION_LIMIT',
  UNSUPPORTED_MEDIA: 'UNSUPPORTED_MEDIA',
  EMPTY_FILE: 'UNSUPPORTED_MEDIA',
  QUEUE_FULL: 'QUEUE_FULL',
  TEST_BUSY: 'QUEUE_FULL',
  INVALID_AUDIO: 'PROVIDER_REJECTED',
  AUDIO_TOO_LONG: 'PROVIDER_REJECTED',
  INVALID_OPTIONS: 'PROVIDER_REJECTED',
  INVALID_CONFIG: 'PROVIDER_REJECTED',
  UNKNOWN_MODEL: 'PROVIDER_REJECTED',
  MODEL_NOT_INSTALLED: 'PROVIDER_REJECTED',
  UNAUTHORIZED: 'PROVIDER_REJECTED',
  WEAK_KEY: 'PROVIDER_REJECTED',
  MODEL_IN_USE: 'PROVIDER_REJECTED',
  MODEL_DOWNLOADING: 'PROVIDER_REJECTED',
  NO_SPACE: 'PROVIDER_REJECTED',
  NOT_CONFIGURED: 'PROVIDER_UNAVAILABLE',
  OUT_OF_MEMORY: 'PROVIDER_UNAVAILABLE',
  FFMPEG_MISSING: 'PROVIDER_UNAVAILABLE',
  JOB_NOT_FOUND: 'PROVIDER_UNAVAILABLE',
};

export const codeOfWhisper = (code: string): SpeechErrorCode => CODE_OF[code] ?? 'INTERNAL';

/** A container's answer as a failure, its own code kept in front for the operator. */
export class WhisperRefusal extends SpeechFailure {
  constructor(
    readonly whisperCode: string,
    message: string
  ) {
    super(codeOfWhisper(whisperCode), message);
  }
}

const unavailable = (message: string) => new SpeechFailure('PROVIDER_UNAVAILABLE', message);

const MISSING_TEXT: Readonly<Record<string, string>> = {
  DISABLED: 'Speech Intelligence is switched off in Tech › Environment Variables.',
  NO_ADDRESS: 'Speech Intelligence has no address. Set Base URL in Tech › Environment Variables.',
  NO_KEY: 'Speech Intelligence has no internal key. Set it in Tech › Environment Variables.',
};

export interface WhisperCall {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  json?: unknown;
  body?: NonNullable<RequestInit['body']>;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

async function refusalOf(res: Response): Promise<SpeechFailure> {
  const body = (await res.json().catch(() => ({}))) as { code?: unknown; message?: unknown };
  const message = typeof body.message === 'string' ? body.message : `The speech service answered HTTP ${res.status}.`;
  return typeof body.code === 'string' ? new WhisperRefusal(body.code, message) : unavailable(message);
}

function transportFailure(error: unknown): SpeechFailure {
  if (error instanceof SpeechFailure) return error;
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
    return new SpeechFailure('TIMED_OUT', 'The speech service did not answer in time.');
  }
  return unavailable(`The speech service could not be reached (${describeFetchFailure(error) ?? 'network error'}).`);
}

/** One call with a given configuration, as the connection test makes it before anything is saved. */
export async function callWhisperWith<T>(config: Pick<WhisperConfig, 'baseUrl' | 'apiKey'>, path: string, call: WhisperCall = {}): Promise<T> {
  const headers: Record<string, string> = { 'x-internal-key': config.apiKey, ...call.headers };
  if (call.json !== undefined) headers['content-type'] = 'application/json';
  try {
    const res = await fetch(`${config.baseUrl}${path}`, {
      method: call.method ?? 'GET',
      headers,
      body: call.json === undefined ? call.body : JSON.stringify(call.json),
      signal: AbortSignal.timeout(call.timeoutMs ?? SHORT_MS),
      ...(call.body instanceof ReadableStream ? { duplex: 'half' } : {}),
    } as RequestInit);
    if (!res.ok) throw await refusalOf(res);
    return (await res.json()) as T;
  } catch (error) {
    throw transportFailure(error);
  }
}

/** One call with the live configuration, refused with the reason when it is not set up. */
export async function callWhisper<T>(path: string, call: WhisperCall = {}): Promise<T> {
  const config = await whisperConfig();
  const missing = whisperMissing(config);
  if (missing) throw unavailable(MISSING_TEXT[missing]);
  return callWhisperWith<T>(config, path, call);
}

/** Send a file, streamed from disk, with its options in a header. */
export function sendFile<T>(path: string, filePath: string, sizeBytes: number, options: Record<string, unknown>, timeoutMs: number): Promise<T> {
  const body = Readable.toWeb(fs.createReadStream(filePath)) as unknown as ReadableStream;
  return callWhisper<T>(path, {
    method: 'POST',
    body,
    headers: {
      'content-type': 'application/octet-stream',
      'content-length': String(sizeBytes),
      'x-speech-options': Buffer.from(JSON.stringify(options)).toString('base64'),
    },
    timeoutMs,
  });
}

export interface WhisperJob {
  id: string;
  state: 'QUEUED' | 'PREPROCESSING' | 'TRANSCRIBING' | 'DIARIZING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  progress: number;
  model: string;
  language: string;
  audio_ms: number;
  queue_ms: number;
  processing_ms: number;
  error_code: string;
  error_message: string;
}

interface WhisperSegment {
  start_ms: number;
  end_ms: number;
  text: string;
  confidence: number;
  speaker: string | null;
  words: { start_ms: number; end_ms: number; text: string; confidence: number }[];
}

export interface WhisperResult {
  model: string;
  language: string;
  language_probability: number;
  duration_ms: number;
  diarization: string;
  text: string;
  segments: WhisperSegment[];
}

export interface WhisperInfo {
  version: string;
  ready: boolean;
  reason: string;
  uptime_seconds: number;
  config: Record<string, string | number | boolean>;
  active_model: string;
  loaded_model: string | null;
  diarization: string;
  queue_length: number;
  running: number;
  deferred: string;
}

export interface WhisperModelRow {
  name: string;
  installed: boolean;
  downloading: boolean;
  disk_mb: number;
  download_mb: number;
  ram_mb: number;
  gpu_mb: number;
  can_translate: boolean;
  active: boolean;
  loaded: boolean;
  error: string;
}

export interface WhisperMetrics {
  resources: {
    cpu_percent: number;
    cpu_count: number;
    memory_percent: number;
    memory_available_mb: number;
    process_memory_mb: number;
    disk_free_mb: number;
    disk_percent: number;
  };
  gpus: { name: string; utilization: number; memory_used_mb: number; memory_total_mb: number }[];
  totals: { completed: number; failed: number; cancelled: number; audio_ms: number; processing_ms: number; queue_ms: number };
  real_time_factor: number | null;
  average_queue_ms: number;
  average_processing_ms: number;
  queue_length: number;
  interactive_queue_length: number;
  running: number;
  deferred: string;
  events: { at: number; reason: string }[];
  uptime_seconds: number;
}

export interface WhisperBenchmark {
  model: string;
  audio_ms: number;
  load_ms: number;
  run_ms: number;
  real_time_factor: number;
  memory_mb: number;
  text: string;
}
