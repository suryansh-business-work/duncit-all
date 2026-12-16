/**
 * The Duncit CRM app talks from the phone through the same Vobiz browser SDK
 * the CRM web uses, hosted in a hidden WebView (the CRM portal's
 * `/voip-bridge.html`). These are the messages the two sides send each other,
 * and the parsers each side reads them with: anything malformed is dropped.
 */
import { CRM_VOIP_ERRORS, type CrmVoipError, type CrmVoipState } from './crm-voip';

/** The page the app loads in its WebView, on the CRM portal's origin. */
export const CRM_VOIP_BRIDGE_PATH = '/voip-bridge.html';

/** App → page. */
export type CrmVoipBridgeCommand =
  | { type: 'login'; token: string }
  | { type: 'token'; token: string | null }
  | { type: 'call'; logId: string; to: string }
  | { type: 'mute'; on: boolean }
  | { type: 'hangup' }
  | { type: 'logout' };

/** Page → app. */
export type CrmVoipBridgeEvent =
  | { type: 'loaded' }
  | { type: 'state'; state: CrmVoipState }
  | { type: 'error'; error: CrmVoipError | null }
  | { type: 'report'; registered: boolean; reason: string | null }
  | { type: 'needToken' }
  | { type: 'placed'; ok: boolean }
  /** The network is back: an app whose sign-in failed signs in again. */
  | { type: 'online' };

const STATES: readonly string[] = ['off', 'registering', 'ready', 'calling', 'connected', 'error'];

type Raw = Record<string, unknown>;

function asObject(raw: unknown): Raw | null {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null;
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isError = (value: unknown): value is CrmVoipError | null =>
  value === null || (typeof value === 'string' && (CRM_VOIP_ERRORS as readonly string[]).includes(value));

/** An app command, or null for anything else. */
export function parseCrmVoipBridgeCommand(raw: unknown): CrmVoipBridgeCommand | null {
  const m = asObject(raw);
  switch (m?.type) {
    case 'login':
      return isText(m.token) ? { type: 'login', token: m.token } : null;
    case 'token':
      return m.token === null || isText(m.token) ? { type: 'token', token: m.token } : null;
    case 'call':
      return isText(m.logId) && typeof m.to === 'string' ? { type: 'call', logId: m.logId, to: m.to } : null;
    case 'mute':
      return typeof m.on === 'boolean' ? { type: 'mute', on: m.on } : null;
    case 'hangup':
    case 'logout':
      return { type: m.type };
    default:
      return null;
  }
}

/** A page event, or null for anything else. */
export function parseCrmVoipBridgeEvent(raw: unknown): CrmVoipBridgeEvent | null {
  const m = asObject(raw);
  switch (m?.type) {
    case 'loaded':
    case 'needToken':
    case 'online':
      return { type: m.type };
    case 'state':
      return typeof m.state === 'string' && STATES.includes(m.state) ? { type: 'state', state: m.state as CrmVoipState } : null;
    case 'error':
      return isError(m.error) ? { type: 'error', error: m.error } : null;
    case 'report':
      return typeof m.registered === 'boolean'
        ? { type: 'report', registered: m.registered, reason: typeof m.reason === 'string' ? m.reason : null }
        : null;
    case 'placed':
      return typeof m.ok === 'boolean' ? { type: 'placed', ok: m.ok } : null;
    default:
      return null;
  }
}
