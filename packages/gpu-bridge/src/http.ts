import { t } from './copy.js';
import { record, text, type Json } from './util.js';

/** The other side answered, and the answer was a refusal. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: Json = {}
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** Nothing usable answered: refused, unreachable, reset, too slow, or not what was asked for. */
export class NetworkError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'NetworkError';
  }
}

const RETRYABLE = new Set([408, 425, 429]);

/** Whether asking again could help: the network, a server that failed, or one that said to slow down. */
export const isTransient = (error: unknown): boolean =>
  error instanceof NetworkError || (error instanceof HttpError && (error.status >= 500 || RETRYABLE.has(error.status)));

export interface RequestOptions {
  method?: string;
  headers?: Record<string, string>;
  /** Sent as JSON, or as it is when it is a form. */
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

function payload(body: unknown): { body?: string | FormData; headers: Record<string, string> } {
  if (body === undefined) return { headers: {} };
  if (body instanceof FormData) return { body, headers: {} };
  return { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } };
}

async function refusal(url: string, response: Response): Promise<HttpError> {
  const answer = record(await response.json().catch(() => ({})));
  return new HttpError(response.status, text(answer.message) || t('gpuBridge.error.answered', { host: new URL(url).host, status: response.status }), answer);
}

/** One request, its body read by `read` inside the same deadline. A redirect is an error: a secret never follows one. */
export async function request<T>(url: string, options: RequestOptions, read: (response: Response) => Promise<T>): Promise<T> {
  const deadline = AbortSignal.timeout(options.timeoutMs ?? 15_000);
  const signal = options.signal ? AbortSignal.any([deadline, options.signal]) : deadline;
  const sent = payload(options.body);
  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: { ...sent.headers, ...options.headers },
      body: sent.body,
      redirect: 'error',
      signal,
    });
    if (!response.ok) throw await refusal(url, response);
    return await read(response);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new NetworkError(t('gpuBridge.error.unreachable', { host: new URL(url).host }), { cause: error });
  }
}

/** The answer as JSON; an empty one is {}. */
export const requestJson = (url: string, options: RequestOptions = {}): Promise<unknown> =>
  request(url, options, async (response) => {
    const body = await response.text();
    return body.trim() === '' ? {} : (JSON.parse(body) as unknown);
  });
