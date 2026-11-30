/**
 * A user-typed string as a literal regex source.
 *
 * Search boxes reach Mongo as `$regex`, and a raw value there is a pattern: a
 * search of `.*` lists everything and a crafted one can pin the event loop.
 * Escaped once, here, so every list that searches by name agrees on it.
 */
export const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/** Exactly six digits — a one-time code as an authenticator app shows it. */
export const SIX_DIGIT_CODE = /^\d{6}$/;

/**
 * One or more digits, nothing else. Mirrors `@duncit/regex`'s `DIGITS`
 * (server/src imports no `@duncit/*` package — keep the two in step).
 */
export const DIGITS = /^\d+$/;

/**
 * Scanners for free text a person wrote (a chat message), not form checks: the
 * web addresses, email addresses and phone-like numbers in it. Every one is
 * global and linear: each run is one character class that stops at the next.
 */
export const HTTP_URLS_IN_TEXT = /https?:\/\/[^\s<>"']+/gi;
export const EMAILS_IN_TEXT = /[^\s@<>(),;:"']{1,64}@[a-z\d-]{1,63}(?:\.[a-z\d-]{1,63}){1,4}/gi;
export const PHONES_IN_TEXT = /\+?\d[\d ()-]{6,18}\d/g;

/** Punctuation that ends a sentence rather than an address: "see https://x.in/a." */
export const TRAILING_PUNCTUATION = /[.,!?;:)\]}]{1,10}$/;

/**
 * A URL slug: lowercase letters and digits in runs joined by single dashes.
 * Mirrors `@duncit/regex`'s `URL_SLUG` (server/src imports no `@duncit/*`
 * package — keep the two in step). Linear: no nested quantifier can overlap.
 */
export const URL_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
