import { firstGraphQLError } from '@duncit/utils';

/**
 * A PASSWORD link's pass, kept per link in this browser so the office TV
 * survives a reload or a restart without asking again. It opens only that
 * link, and only until it expires (a week at most, never past the link).
 */

const keyOf = (token: string) => `live_dashboard_pass:${token}`;

interface Stored {
  pass: string;
  expires_at: string;
}

const isStored = (value: unknown): value is Stored =>
  typeof value === 'object' && value !== null && typeof (value as Stored).pass === 'string' && typeof (value as Stored).expires_at === 'string';

export function readPass(token: string, now = Date.now()): string | null {
  const raw = globalThis.localStorage?.getItem(keyOf(token));
  if (!raw) return null;
  let stored: unknown = null;
  try {
    stored = JSON.parse(raw);
  } catch {
    stored = null;
  }
  if (!isStored(stored) || Date.parse(stored.expires_at) <= now) {
    forgetPass(token);
    return null;
  }
  return stored.pass;
}

export function savePass(token: string, pass: string, expiresAt: string): void {
  globalThis.localStorage?.setItem(keyOf(token), JSON.stringify({ pass, expires_at: expiresAt }));
}

export function forgetPass(token: string): void {
  globalThis.localStorage?.removeItem(keyOf(token));
}

/** The server's refusal code (LINK_EXPIRED, PASSWORD_REQUIRED, FORBIDDEN…), or null. */
export const refusalOf = (error: unknown): string | null => {
  const code = firstGraphQLError(error)?.extensions?.code;
  return typeof code === 'string' ? code : null;
};
