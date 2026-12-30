/**
 * The one POST the apps pages make to the API. The visitor's cookie consent
 * travels with every call (as on the watch page), and the sign-in token when
 * there is one. A refused call throws an {@link ApiError} carrying the
 * server's code, so callers can tell "too many tries" from anything else; an
 * expired token is dropped so the next call goes out signed out.
 */
import { CONSENT_HEADER, consentHeaderValue, readWebConsent } from '@duncit/utils';
import { clearSession, readToken } from './session';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
    /** The refusal's own details, such as how long to wait before asking again. */
    readonly extensions?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface Payload<T> {
  data?: T | null;
  errors?: { message: string; extensions?: { code?: string } & Record<string, unknown> }[];
}

const RATE_LIMIT_CODES = new Set(['TOO_MANY_REQUESTS', 'RATE_LIMITED']);

/** Whether an error is the API asking the visitor to slow down. */
export const isRateLimited = (error: unknown): boolean => error instanceof ApiError && error.code !== null && RATE_LIMIT_CODES.has(error.code);

export async function askApi<T>(url: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const token = readToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json', [CONSENT_HEADER]: consentHeaderValue(readWebConsent()) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ query, variables }) });
  const payload = (await response.json().catch(() => ({}))) as Payload<T>;
  const error = payload.errors?.[0];
  if (error || !payload.data) {
    const code = error?.extensions?.code ?? (response.status === 429 ? 'TOO_MANY_REQUESTS' : null);
    if (code === 'UNAUTHENTICATED' && token) clearSession();
    throw new ApiError(error?.message ?? `HTTP ${response.status}`, code, error?.extensions);
  }
  return payload.data;
}
