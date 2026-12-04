/**
 * The one place this server talks to the Vobiz REST API.
 *
 * Vobiz authenticates with two headers (`X-Auth-ID`, `X-Auth-Token`), not
 * Basic auth, and its paths are case sensitive: `Account`, `Call` and
 * `Recording` are capitalised, `cdr` and `balance` are not, and the call
 * endpoints need their trailing slash. A non-2xx answer is a result, never an
 * exception, so every caller decides what a refusal means for its own flow.
 */

export const VOBIZ_API_BASE = 'https://api.vobiz.ai';
const TIMEOUT_MS = 15_000;

export interface VobizAuth {
  authId: string;
  authToken: string;
  /** `https://api.vobiz.ai` unless the Tech portal overrides it. */
  apiBase: string;
}

export interface VobizResponse {
  ok: boolean;
  status: number;
  data: Record<string, unknown>;
}

/** `/Account/{auth_id}` + the rest, the prefix every account resource sits under. */
export const accountPath = (auth: Pick<VobizAuth, 'authId'>, rest: string): string =>
  `/Account/${encodeURIComponent(auth.authId)}${rest}`;

export const vobizHeaders = (auth: Pick<VobizAuth, 'authId' | 'authToken'>): Record<string, string> => ({
  'X-Auth-ID': auth.authId,
  'X-Auth-Token': auth.authToken,
});

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** A field of a Vobiz answer as text ('' when absent). */
export const text = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
};

/** A field of a Vobiz answer as a number (amounts arrive as strings), or null. */
export const num = (value: unknown): number | null => {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(text(value));
  return Number.isFinite(parsed) ? parsed : null;
};

/** Vobiz's own reason for a refusal, when it gave one. */
export function vobizError(res: VobizResponse, fallback: string): string {
  const reason = text(res.data.error) || text(res.data.message) || text(res.data.detail);
  return reason ? `${fallback}: ${reason}` : `${fallback} (HTTP ${res.status})`;
}

export async function vobizRequest(
  auth: VobizAuth,
  path: string,
  options: { method?: 'GET' | 'POST' | 'DELETE'; json?: Record<string, unknown> } = {}
): Promise<VobizResponse> {
  const method = options.method ?? (options.json ? 'POST' : 'GET');
  const res = await fetch(`${auth.apiBase.replace(/\/$/, '')}/api/v1${path}`, {
    method,
    headers: {
      ...vobizHeaders(auth),
      Accept: 'application/json',
      ...(options.json ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.json ? JSON.stringify(options.json) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // A hangup answers 204 with no body.
  const raw = res.status === 204 ? '' : await res.text().catch(() => '');
  let data: Record<string, unknown> = {};
  try {
    data = raw ? asRecord(JSON.parse(raw)) : {};
  } catch {
    data = { message: raw.slice(0, 200) };
  }
  return { ok: res.ok, status: res.status, data };
}
