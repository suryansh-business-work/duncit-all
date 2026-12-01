/**
 * What may leave the worker as text. Addresses lose their query values, and
 * free text loses anything that looks like a person's contact details, a token
 * or a number somebody could be paid or charged with.
 */

const MAX_TEXT = 500;
const MAX_URL = 300;
const LONG_SEGMENT = 40;

const PATTERNS: readonly (readonly [RegExp, string])[] = [
  // A JSON Web Token.
  [/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g, '[redacted]'],
  [/\b(?:bearer|basic)\s+[\w.~+/=-]{8,}/gi, '[redacted]'],
  // An email address, or a UPI id.
  [/[\w.+-]{1,64}@[\w-]{2,64}(?:\.[\w-]{2,24}){0,4}/g, '[contact]'],
  // A phone, account or card number: 9 digits or more, however they are spaced.
  [/\+?\d(?:[\s-]?\d){8,18}/g, '[number]'],
  // A long opaque string: a key, a session id, a signed link.
  [/\b[A-Za-z0-9_-]{48,}\b/g, '[redacted]'],
];

/** Free text with contacts, numbers and tokens removed, capped. */
export function safeText(raw: string, max: number = MAX_TEXT): string {
  let text = raw;
  for (const [pattern, replacement] of PATTERNS) text = text.replaceAll(pattern, replacement);
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** `rahul%40duncit.com` is as readable as `rahul@duncit.com`, so a path part is judged decoded. */
function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** An address without its user info, query values, fragment or long opaque path parts. */
export function safeUrl(raw: string): string {
  if (!URL.canParse(raw)) return '';
  const url = new URL(raw);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return `${url.protocol}…`;
  const path = url.pathname
    .split('/')
    .map((part) => (part.length > LONG_SEGMENT ? '…' : safeText(decoded(part))))
    .join('/');
  const keys = [...new Set(url.searchParams.keys())].slice(0, 10).map((key) => `${safeText(key, 30)}=…`);
  const query = keys.length > 0 ? `?${keys.join('&')}` : '';
  return `${url.host}${path}${query}`.slice(0, MAX_URL);
}
