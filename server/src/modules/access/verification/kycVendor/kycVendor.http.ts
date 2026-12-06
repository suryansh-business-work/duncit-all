import { KycVendorError } from './kycVendor.types';

/** A vendor that accepts the connection and never answers must not hold the person's request open. */
export const KYC_TIMEOUT_MS = 15_000;

/** A vendor's JSON body. Read it with {@link pick} and {@link pickText}, never by casting. */
export type VendorJson = Record<string, unknown>;

export interface VendorAnswer {
  status: number;
  data: VendorJson;
}

/** The value at a dotted path (`data.reference_id`), or undefined. Pure. */
export function pick(json: unknown, path: string): unknown {
  let at: unknown = json;
  for (const key of path.split('.')) {
    if (at === null || typeof at !== 'object') return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return at;
}

/** The value at a path as trimmed text — numbers too, since vendors send ids as either. Empty when absent. Pure. */
export function pickText(json: unknown, path: string): string {
  const value = pick(json, path);
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

/**
 * One JSON POST to a KYC vendor. A credential refusal, a timeout, a network
 * failure or a 5xx becomes a {@link KycVendorError} naming the vendor; any other
 * status comes back for the adapter to read, because vendors report "no such
 * PAN" or "wrong OTP" as 4xx (or even 200) with a message.
 */
export async function postVendorJson(
  vendorLabel: string,
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>
): Promise<VendorAnswer> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(KYC_TIMEOUT_MS),
    });
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    if (name === 'TimeoutError' || name === 'AbortError') {
      throw new KycVendorError(`${vendorLabel} did not answer within ${KYC_TIMEOUT_MS / 1000}s`);
    }
    throw new KycVendorError(`${vendorLabel} could not be reached`);
  }
  const parsed: unknown = await res.json().catch(() => ({}));
  const data: VendorJson = parsed !== null && typeof parsed === 'object' ? (parsed as VendorJson) : {};
  if (res.status === 401 || res.status === 403) {
    throw new KycVendorError(`${vendorLabel} refused the API keys (HTTP ${res.status}); check them in Tech > Environment`);
  }
  if (res.status >= 500) throw new KycVendorError(`${vendorLabel} had an error (HTTP ${res.status})`);
  return { status: res.status, data };
}

/** The vendor's own words for a refusal, trimmed for a log line. */
export const vendorMessage = (data: VendorJson, fallback: string): string => {
  const said = ['data.message', 'message', 'error', 'message_code'].map((path) => pickText(data, path)).find(Boolean);
  return said ? said.slice(0, 300) : fallback;
};
