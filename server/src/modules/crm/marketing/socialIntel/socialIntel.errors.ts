import { SocialApiError } from '../social/providers/http';
import { INTEL_PROVIDER, type IntelDiagnostic, type IntelDiagnosticCode } from './socialIntel.types';

/**
 * A failed Business Discovery call, as a diagnostic a person can act on.
 *
 * Meta answers code 110 / subcode 2207013 both for a personal account and for
 * a username that does not exist, so that answer is UNVERIFIABLE_PROFILE —
 * "Meta will not show it" — and never evidence that the profile is fake.
 * Nothing here carries a token: Meta's error text never holds one, and the
 * request URL (which does) is not part of the message.
 */

const INVALID_TOKEN = 190;
const TOKEN_EXPIRED_SUBCODE = 463;
const NOT_A_BUSINESS = { code: 110, subcode: 2207013 } as const;
const OBJECT_MISSING = { code: 100, subcode: 33 } as const;
/** `(#100) … nonexisting field` and friends: the app may not ask for one of the fields. */
export const INVALID_PARAMETER = 100;
const PERMISSION_CODES = new Set([3, 10]);
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613]);
/** Meta's business-use-case limits (80002 is Instagram's). */
const BUC_RATE_LIMIT = { min: 80_000, max: 80_099 } as const;
const TRANSIENT_CODES = new Set([1, 2, -1]);
const POLICY_BLOCK = 368;
const MESSAGE_LIMIT = 300;
const SERVER_ERROR_STATUS = 500;

const metaWords = (error: SocialApiError) => error.message.replace(/^[A-Za-z]+:\s*/, '').slice(0, MESSAGE_LIMIT);

const PLAIN: Record<IntelDiagnosticCode, string> = {
  API_RESTRICTED: 'Meta refused this request for the connected account.',
  PERMISSION_MISSING: 'The connected Instagram account lacks a permission Business Discovery needs (instagram_basic and instagram_manage_insights).',
  TOKEN_EXPIRED: 'The connected Instagram account’s token has expired. Reconnect it in Marketing › Social Accounts.',
  RATE_LIMITED: 'Meta is limiting how often Duncit may read profiles. The read is retried later; earlier evidence is kept.',
  TEMPORARY_ERROR: 'Meta had a temporary problem. The read is retried later; earlier evidence is kept.',
  INSUFFICIENT_EVIDENCE: 'The profile was read, but it does not show enough to settle this.',
  CONFLICTING_EVIDENCE: 'Sources disagree about this, so a person must decide.',
  UNVERIFIABLE_PROFILE: 'Meta does not return this username as a business or creator account. It may be a personal or private account, or the username may be wrong — this alone does not mean the profile is fake.',
  REAUTHORIZATION_REQUIRED: 'No connected Instagram account can read profiles. Connect or reconnect one in Marketing › Social Accounts.',
};

const RETRYABLE: ReadonlySet<IntelDiagnosticCode> = new Set(['RATE_LIMITED', 'TEMPORARY_ERROR']);

/** A diagnostic with the plain words for its code, optionally followed by Meta's own reason. */
export function diagnostic(
  code: IntelDiagnosticCode,
  extra: { detail?: string; meta_code?: number | null; meta_subcode?: number | null; trace_id?: string | null; now?: Date } = {}
): IntelDiagnostic {
  const detail = extra.detail ? ` (${extra.detail})` : '';
  return {
    code,
    provider: INTEL_PROVIDER,
    message: `${PLAIN[code]}${detail}`.slice(0, MESSAGE_LIMIT * 2),
    meta_code: extra.meta_code ?? null,
    meta_subcode: extra.meta_subcode ?? null,
    trace_id: extra.trace_id ?? null,
    retryable: RETRYABLE.has(code),
    at: (extra.now ?? new Date()).toISOString(),
  };
}

const isPair = (error: SocialApiError, pair: { code: number; subcode: number }) => error.code === pair.code && error.subcode === pair.subcode;

/** The diagnostic code of a Meta refusal, from its code, subcode and HTTP status. */
export function codeOf(error: SocialApiError): IntelDiagnosticCode {
  const code = error.code;
  if (isPair(error, NOT_A_BUSINESS) || isPair(error, OBJECT_MISSING)) return 'UNVERIFIABLE_PROFILE';
  if (error.expired || code === INVALID_TOKEN) return error.subcode === TOKEN_EXPIRED_SUBCODE ? 'TOKEN_EXPIRED' : 'REAUTHORIZATION_REQUIRED';
  if (code === null) return error.status >= SERVER_ERROR_STATUS ? 'TEMPORARY_ERROR' : 'API_RESTRICTED';
  if (PERMISSION_CODES.has(code) || (code >= 200 && code <= 299)) return 'PERMISSION_MISSING';
  if (RATE_LIMIT_CODES.has(code) || (code >= BUC_RATE_LIMIT.min && code <= BUC_RATE_LIMIT.max)) return 'RATE_LIMITED';
  if (TRANSIENT_CODES.has(code) || error.status >= SERVER_ERROR_STATUS) return 'TEMPORARY_ERROR';
  if (code === POLICY_BLOCK) return 'API_RESTRICTED';
  return 'API_RESTRICTED';
}

/** Any thrown value from a lookup, as a diagnostic. A network failure (no Meta answer at all) is temporary. */
export function diagnoseError(error: unknown, now = new Date()): IntelDiagnostic {
  if (!(error instanceof SocialApiError)) return diagnostic('TEMPORARY_ERROR', { now });
  return diagnostic(codeOf(error), {
    detail: `Meta said: ${metaWords(error)}`,
    meta_code: error.code,
    meta_subcode: error.subcode,
    trace_id: error.traceId,
    now,
  });
}
