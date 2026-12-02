import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';

/**
 * Vobiz signs every voice callback with the account's auth token.
 *
 *  - V3 (`X-Vobiz-Signature-V3` + nonce) = base64(HMAC-SHA256(token, baseURL + "." + nonce))
 *    proves the request came from Vobiz, for exactly this URL.
 *  - V1 (`X-Vobiz-Signature`) = base64(HMAC-SHA1(token, baseURL + "k1=v1&k2=v2…"))
 *    over the decoded form fields sorted by name: the only one that covers the
 *    parameters, so a changed CallStatus or Duration is caught.
 *
 * Both are required, and the base URL is the callback with its query removed:
 * that is why every Vobiz route carries the log id in its PATH, which the
 * signature covers. A nonce seen in the last five minutes is refused, so a
 * captured callback cannot be replayed.
 */

export type VobizForm = Record<string, string | string[] | undefined>;

const NONCE_TTL_MS = 5 * 60_000;
const seenNonces = new Map<string, number>();

const hmac = (algo: 'sha1' | 'sha256', key: string, message: string) =>
  crypto.createHmac(algo, key).update(message).digest('base64');

function safeEqual(expected: string, received: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));

/** The V1 message: the base URL followed by every form field, sorted by name. */
export function v1Message(baseUrl: string, form: VobizForm): string {
  const pairs = Object.keys(form)
    .sort((a, b) => (a < b ? -1 : Number(a > b)))
    .map((key) => `${key}=${first(form[key])}`);
  return baseUrl + pairs.join('&');
}

export function isValidV1(token: string, baseUrl: string, form: VobizForm, signature: string | undefined): boolean {
  return !!signature && safeEqual(hmac('sha1', token, v1Message(baseUrl, form)), signature);
}

export function isValidV3(token: string, baseUrl: string, nonce: string | undefined, signature: string | undefined): boolean {
  return !!signature && !!nonce && safeEqual(hmac('sha256', token, `${baseUrl}.${nonce}`), signature);
}

/** True the first time a nonce is seen within the window; old entries are swept on the way. */
export function claimNonce(nonce: string, now = Date.now()): boolean {
  for (const [key, at] of seenNonces) if (now - at > NONCE_TTL_MS) seenNonces.delete(key);
  if (seenNonces.has(nonce)) return false;
  seenNonces.set(nonce, now);
  return true;
}

/** Test seam: forget every nonce. */
export const resetVobizNonces = () => seenNonces.clear();

/**
 * Admits a Vobiz callback only when both signatures hold for the URL Vobiz was
 * given (rebuilt from `resolveBaseUrl`, never from the proxied request's host).
 * Anything else gets an empty 403. Mount it after the url-encoded body parser.
 */
export function requireVobizSignature(route: string, resolveBaseUrl: () => Promise<string>): RequestHandler {
  return async (req, res, next) => {
    const [token, rawBase] = await Promise.all([getRuntimeEnvValue('VOBIZ_AUTH_TOKEN'), resolveBaseUrl()]);
    const base = rawBase.trim().replace(/\/$/, '');
    const callbackBase = `${base}${req.originalUrl.split('?')[0]}`;
    const nonce = req.get('X-Vobiz-Signature-V3-Nonce');
    const form: VobizForm = req.method === 'GET' ? (req.query as VobizForm) : (req.body ?? {});
    const signed =
      !!base &&
      !!token.trim() &&
      isValidV3(token.trim(), callbackBase, nonce, req.get('X-Vobiz-Signature-V3')) &&
      isValidV1(token.trim(), callbackBase, form, req.get('X-Vobiz-Signature'));
    if (signed && nonce && claimNonce(nonce)) {
      next();
      return;
    }
    // Only why it was refused: no body, numbers or query in the log.
    logs.server.warn('vobiz', route, {
      msg: signed ? 'Refused a replayed Vobiz callback' : 'Refused an unsigned or wrongly signed Vobiz callback',
      has_signature: !!req.get('X-Vobiz-Signature-V3'),
      configured: !!token.trim() && !!base,
    });
    res.status(403).end();
  };
}
