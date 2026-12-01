import { getToken } from '../../../lib/session';
import { urlConfigs } from '../../../config/url-configs';
import type { Line } from './live.phrases';

/** What one model heard in one stretch of sound. */
export interface LivePiece {
  model: string;
  language: string;
  language_probability: number;
  audio_ms: number;
  load_ms: number;
  run_ms: number;
  segments: Line[];
}

export class LiveError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'LiveError';
  }

  /** Another model holds the machine, or too much was asked at once: worth asking again in a moment. */
  get busy(): boolean {
    return this.status === 429;
  }
}

interface Ask {
  model: string;
  language: string;
  samples: Int16Array<ArrayBuffer>;
  signal: AbortSignal;
}

/** Binary, so plain HTTP beside GraphQL: the same server, token and roles. */
export async function hearPiece({ model, language, samples, signal }: Ask): Promise<LivePiece> {
  const address = new URL(urlConfigs.graphqlUrl);
  address.pathname = `/speech/live/${encodeURIComponent(model)}`;
  address.searchParams.set('language', language);
  const res = await fetch(address.href, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/octet-stream' },
    body: samples,
    signal,
  });
  if (res.ok) return (await res.json()) as LivePiece;
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  throw new LiveError(body.message ?? `HTTP ${res.status}`, res.status);
}
