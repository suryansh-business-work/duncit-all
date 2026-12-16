/**
 * Talking from the CRM web or the Duncit CRM app (in-app calling through
 * Vobiz): the agent's microphone and speaker are the browser's or the phone's,
 * and only the lead's phone rings. Shared by the CRM portal's `useVobizPhone`
 * and the app's, so both read the same causes, offer the same fallback and
 * refresh their token on the same schedule. Framework-free on purpose.
 */

/** The custom SIP header that carries the call log id (Vobiz forwards only `X-VH-*`). */
export const CRM_VOIP_LOG_HEADER = 'X-VH-LogId';
/** Vobiz's SIP registrar and its WebSocket, as the Vobiz browser SDK connects to them. */
export const CRM_VOIP_DOMAIN = 'registrar.vobiz.ai';
export const CRM_VOIP_WS_SERVER = 'wss://registrar.vobiz.ai:5063';
/** A signed-in client tells the server it is still there this often (the Tech portal reads it). */
export const CRM_VOIP_HEARTBEAT_MS = 4 * 60_000;

/** Where the agent talks from on a portal call: this browser or app, or their own phone (the bridge). */
export const CRM_TALK_FROM = ['IN_APP', 'PHONE'] as const;
export type CrmTalkFrom = (typeof CRM_TALK_FROM)[number];

export const isCrmTalkFrom = (value: unknown): value is CrmTalkFrom =>
  typeof value === 'string' && (CRM_TALK_FROM as readonly string[]).includes(value);

/**
 * The browser (or app) is the default whenever in-app calling is available; a
 * saved "My phone" is kept. A server that does not offer it leaves the phone.
 */
export function crmDefaultTalkFrom(inAppAvailable: boolean | null | undefined, saved?: unknown): CrmTalkFrom {
  if (!inAppAvailable) return 'PHONE';
  return isCrmTalkFrom(saved) ? saved : 'IN_APP';
}

/** The in-app phone's own state, before and during a call. */
export type CrmVoipState = 'off' | 'registering' | 'ready' | 'calling' | 'connected' | 'error';

/** Why the in-app phone cannot sign in or call, each with its own message. */
export const CRM_VOIP_ERRORS = [
  'MIC_DENIED',
  'NO_MIC',
  'NOT_SUPPORTED',
  'NOT_REGISTERED',
  'TOKEN',
  'NETWORK',
  'BUSY',
  'NO_ANSWER',
  'REJECTED',
  'FAILED',
] as const;
export type CrmVoipError = (typeof CRM_VOIP_ERRORS)[number];

export const CRM_VOIP_ERROR_KEYS: Readonly<Record<CrmVoipError, string>> = {
  MIC_DENIED: 'crm.call.voip.errorMicDenied',
  NO_MIC: 'crm.call.voip.errorNoMic',
  NOT_SUPPORTED: 'crm.call.voip.errorNotSupported',
  NOT_REGISTERED: 'crm.call.voip.errorNotRegistered',
  TOKEN: 'crm.call.voip.errorToken',
  NETWORK: 'crm.call.voip.errorNetwork',
  BUSY: 'crm.call.voip.errorBusy',
  NO_ANSWER: 'crm.call.voip.errorNoAnswer',
  REJECTED: 'crm.call.voip.errorRejected',
  FAILED: 'crm.call.voip.errorFailed',
};

const CAUSES: ReadonlyArray<readonly [CrmVoipError, readonly string[]]> = [
  ['MIC_DENIED', ['user denied media access', 'notallowederror', 'permission denied', 'permissiondeniederror']],
  ['NO_MIC', ['notfounderror', 'devicesnotfounderror', 'requested device not found', 'notreadableerror']],
  ['NOT_SUPPORTED', ['webrtc not supported', 'webrtc error', 'notsupportederror']],
  ['TOKEN', ['invalid_access_token', 'access_token_expired', 'authentication error', 'max_allowed_login_reached', 'forbidden', 'unauthorized']],
  ['NETWORK', ['connection error', 'rtp timeout', 'no ack', 'request timeout', 'network', 'transport error']],
  ['BUSY', ['busy']],
  ['NO_ANSWER', ['no answer', 'unavailable', 'expires', 'not found']],
  ['REJECTED', ['rejected', 'declined']],
];

/** The error a SIP or media failure stands for, from the SDK's cause text or the browser's error name. */
export function crmVoipErrorFromCause(cause: unknown): CrmVoipError {
  const raw = cause && typeof cause === 'object' && 'name' in cause ? String((cause as { name: unknown }).name) : String(cause ?? '');
  const text = raw.trim().toLowerCase();
  if (!text) return 'FAILED';
  return CAUSES.find(([, words]) => words.some((word) => text.includes(word)))?.[0] ?? 'FAILED';
}

/** Failures of the agent's own side, where calling from their phone still works: the dialog offers it. */
const FALLBACK: ReadonlySet<CrmVoipError> = new Set(['MIC_DENIED', 'NO_MIC', 'NOT_SUPPORTED', 'NOT_REGISTERED', 'TOKEN', 'NETWORK']);
export const crmVoipOffersPhone = (error: CrmVoipError | null | undefined): boolean => !!error && FALLBACK.has(error);

/** Ask for a new token this long before the old one expires. */
const REFRESH_LEAD_MS = 5 * 60_000;
const MIN_REFRESH_MS = 30_000;

/** How long until the token should be renewed: five minutes before it expires, never sooner than 30 seconds. */
export function crmVoipRefreshDelayMs(expiresAt: string | null | undefined, now: number = Date.now()): number {
  const expiry = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  if (!Number.isFinite(expiry)) return MIN_REFRESH_MS;
  return Math.max(expiry - now - REFRESH_LEAD_MS, MIN_REFRESH_MS);
}

/** The SIP URI a client signed in with a token registers as. */
export const crmVoipUri = (identity: string): string => `sip:${identity}@${CRM_VOIP_DOMAIN}`;

/**
 * The number dialled from the client. Vobiz ignores it for an in-app call (the
 * answer URL dials the lead stored on the log), but the SIP request still needs
 * a destination, so it carries the lead's number in digits only.
 */
export const crmVoipDestination = (to: string): string => to.replace(/\D/g, '') || 'lead';

/**
 * Start Call is ready for a call talked from the browser or app: the carrier is
 * set up with a Call From number, the contact has a number and the in-app phone
 * is signed in. No agent phone is needed: it never rings.
 */
export const crmCanStartInAppCall = (
  setup: { configured: boolean; from_number?: string | null } | null | undefined,
  to: string | null | undefined,
  state: CrmVoipState,
): boolean => !!setup?.configured && !!setup.from_number && !!to?.trim() && state === 'ready';
