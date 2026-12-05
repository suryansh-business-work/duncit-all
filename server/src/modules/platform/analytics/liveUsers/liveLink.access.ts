import jwt from 'jsonwebtoken';
import { GraphQLError } from 'graphql';

/**
 * Opening a PASSWORD link once on a screen, not on every refresh.
 *
 * The right password is exchanged for a short pass (a JWT signed with a key
 * derived from JWT_SECRET for this purpose only, so it can never be mistaken
 * for a session), bound to the link and to its password version: changing or
 * revoking the link ends every pass at once. The TV keeps the pass and sends
 * it with each reading.
 *
 * Wrong passwords are counted per link and address; past MAX_ATTEMPTS in the
 * window the link answers TOO_MANY_ATTEMPTS until the window passes.
 */

const PURPOSE = 'live-dashboard-link';
const passSecret = () => `${process.env.JWT_SECRET || 'dev-secret'}:${PURPOSE}`;

/** A pass lasts at most this long, and never past the link's own expiry. */
export const PASS_MAX_MS = 7 * 24 * 3_600_000;

export function issuePass(linkId: string, version: number, linkExpiresAt: Date, now = new Date()): { pass: string; expires_at: Date } {
  const expiresAt = new Date(Math.min(linkExpiresAt.getTime(), now.getTime() + PASS_MAX_MS));
  const seconds = Math.max(1, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));
  const pass = jwt.sign({ l: linkId, v: version, p: PURPOSE }, passSecret(), { expiresIn: seconds });
  return { pass, expires_at: expiresAt };
}

/** Whether a pass opens this link at this password version. */
export function passOpens(pass: string | null | undefined, linkId: string, version: number): boolean {
  if (!pass) return false;
  try {
    const claims = jwt.verify(pass, passSecret()) as { l?: string; v?: number; p?: string };
    return claims.p === PURPOSE && claims.l === linkId && claims.v === version;
  } catch {
    return false;
  }
}

export const MAX_ATTEMPTS = 10;
export const ATTEMPT_WINDOW_MS = 15 * 60_000;
const attempts = new Map<string, { count: number; since: number }>();

/** Refuse when this link and address already used up their wrong guesses. */
export function assertAttemptsLeft(linkId: string, address: string, now = Date.now()): void {
  const entry = attempts.get(`${linkId}:${address}`);
  if (entry && now - entry.since < ATTEMPT_WINDOW_MS && entry.count >= MAX_ATTEMPTS) {
    throw new GraphQLError('Too many wrong passwords. Try again in 15 minutes.', { extensions: { code: 'TOO_MANY_ATTEMPTS' } });
  }
}

export function recordWrongAttempt(linkId: string, address: string, now = Date.now()): void {
  const key = `${linkId}:${address}`;
  const entry = attempts.get(key);
  if (!entry || now - entry.since >= ATTEMPT_WINDOW_MS) attempts.set(key, { count: 1, since: now });
  else entry.count += 1;
  if (attempts.size > 10_000) attempts.delete(attempts.keys().next().value as string);
}

export function clearAttempts(linkId: string, address: string): void {
  attempts.delete(`${linkId}:${address}`);
}
