import type { Capability } from './capabilities/registry';

/**
 * The evidence every OpenWA answer carries, so an AI client (and the Tech portal) can tell a verified
 * answer from an empty one, an engine that cannot do it, and a record it simply could not reach.
 *
 *   VERIFIED            the gateway answered all that was asked.
 *   PARTIALLY_VERIFIED  it answered, but not all of it: more pages, a trimmed answer, a live read that
 *                       fell back to the cache, or one source of several that failed.
 *   UNVERIFIED          nothing could be confirmed (a refusal, an outage); the record may still exist.
 *   UNSUPPORTED         the engine the gateway runs cannot do this (HTTP 501 / engine matrix).
 *   NO_DATA             the gateway answered and holds nothing for this request.
 *
 * Inaccessible is never reported as nonexistent: a 404 from the gateway is UNVERIFIED with a reason.
 */

export type Verification = 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNVERIFIED' | 'UNSUPPORTED' | 'NO_DATA';
export type EvidenceSource = 'OPENWA_LIVE' | 'OPENWA_STORE' | 'DUNCIT_CACHE' | 'DUNCIT_REGISTRY' | 'DUNCIT_EVENTS';

export type OpenWaErrorCode =
  | 'INVALID_INPUT'
  | 'UNKNOWN_CAPABILITY'
  | 'CAPABILITY_DISABLED'
  | 'FORBIDDEN'
  | 'ACCOUNT_NOT_FOUND'
  | 'ACCOUNT_BLOCKED'
  | 'NOT_CONNECTED'
  | 'CHAT_NOT_ALLOWED'
  | 'CONSENT_REQUIRED'
  | 'RATE_LIMITED'
  | 'ENGINE_UNSUPPORTED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'GATEWAY_REFUSED_KEY'
  | 'GATEWAY_UNREACHABLE'
  | 'GATEWAY_ERROR';

export interface EvidenceScope {
  account_id: string | null;
  account_phone: string | null;
  chat_id: string | null;
  chat_kind: string | null;
}

export interface EvidenceCapability {
  op: string;
  tool: string | null;
  access: string;
  engines: string;
  /** The engine the gateway runs, when known. */
  engine: string | null;
  /** False when the running engine cannot do it; null when not known. */
  supported: boolean | null;
}

export interface EvidencePage {
  limit: number | null;
  offset: number | null;
  returned: number;
  /** null when the gateway gives no way to tell. */
  has_more: boolean | null;
  complete: boolean;
}

export interface EvidenceError {
  code: OpenWaErrorCode;
  message: string;
  http_status: number | null;
}

export interface OpenWaEvidence {
  status: 'OK' | 'ERROR';
  verification: Verification;
  source: EvidenceSource;
  live: boolean;
  /** When this answer was read (ISO 8601, UTC). */
  synced_at: string;
  /** Every timestamp in the answer is ISO 8601 in this zone. */
  timezone: 'UTC';
  scope: EvidenceScope;
  capability: EvidenceCapability | null;
  evidence_ids: string[];
  page: EvidencePage | null;
  error: EvidenceError | null;
  reasons: string[];
  data: unknown;
}

export const EMPTY_SCOPE: EvidenceScope = { account_id: null, account_phone: null, chat_id: null, chat_kind: null };

export function capabilityRef(capability: Capability, engine: string | null, supported: boolean | null): EvidenceCapability {
  return { op: capability.op, tool: capability.tool, access: capability.access, engines: capability.engines, engine, supported };
}

/** An answer that failed before or at the gateway. */
export function failure(
  code: OpenWaErrorCode,
  message: string,
  extra: Partial<Pick<OpenWaEvidence, 'scope' | 'capability' | 'source' | 'live' | 'reasons' | 'evidence_ids'>> & { http_status?: number | null } = {}
): OpenWaEvidence {
  return {
    status: 'ERROR',
    verification: code === 'ENGINE_UNSUPPORTED' ? 'UNSUPPORTED' : 'UNVERIFIED',
    source: extra.source ?? 'OPENWA_LIVE',
    live: extra.live ?? false,
    synced_at: new Date().toISOString(),
    timezone: 'UTC',
    scope: extra.scope ?? EMPTY_SCOPE,
    capability: extra.capability ?? null,
    evidence_ids: extra.evidence_ids ?? [],
    page: null,
    error: { code, message, http_status: extra.http_status ?? null },
    reasons: extra.reasons ?? [message],
    data: null,
  };
}

/** What a gateway refusal means, by its HTTP status; the gateway's own words go in the message. */
export function codeForStatus(status: number): OpenWaErrorCode {
  if (status === 400 || status === 422) return 'INVALID_INPUT';
  if (status === 401 || status === 403) return 'GATEWAY_REFUSED_KEY';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 501) return 'ENGINE_UNSUPPORTED';
  if (status === 502 || status === 503 || status === 504) return 'GATEWAY_UNREACHABLE';
  return 'GATEWAY_ERROR';
}

/** The reason a refusal is given, in words a person reads. */
export function reasonForStatus(status: number, gatewayText: string | null): string {
  const said = gatewayText ? ` The gateway said: ${gatewayText}` : '';
  switch (codeForStatus(status)) {
    case 'NOT_FOUND':
      return `The gateway does not hold this record. It may still exist on WhatsApp but cannot be reached from this account.${said}`;
    case 'ENGINE_UNSUPPORTED':
      return `The WhatsApp engine the gateway runs cannot do this.${said}`;
    case 'CONFLICT':
      return `The account is not ready for this right now (it may be linking or reconnecting).${said}`;
    case 'RATE_LIMITED':
      return `The gateway is pacing requests; try again shortly.${said}`;
    case 'GATEWAY_REFUSED_KEY':
      return `The gateway refused the server's key. Ask the Tech team to check OpenWA.${said}`;
    case 'INVALID_INPUT':
      return `The gateway refused the input.${said}`;
    default:
      return `The gateway could not answer (HTTP ${status}).${said}`;
  }
}
