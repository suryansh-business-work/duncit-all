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

/** A Slack channel to post to: its id or its name with or without the `#`. Mirrors `@duncit/regex`'s `SLACK_CHANNEL`. */
export const SLACK_CHANNEL = /^#?[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

/** A time of day as the pickers keep it, 00:00 to 23:59. Mirrors `@duncit/forms`' `TIME_OF_DAY_PATTERN`. */
export const TIME_OF_DAY = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const BLANK_IN_BRACKETS = /\[(?!\d{1,4}\])[^[\]\n]{1,60}\]/;
const BLANK_IN_BRACES = /\{{1,2}[^{}\n]{1,60}\}{1,2}/;
const BLANK_IN_ANGLES = /<[A-Za-z][^<>\n]{0,59}>/;
const BLANK_RULE = /_{3,}|\bX{4,}\b/;

/**
 * Something left in a message for a person to fill in: `[event date]`,
 * `{name}`, `<link>`, `____` or `XXXX`. Mirrors `@duncit/regex`'s
 * `PLACEHOLDER` (keep the two in step). Unanchored; linear.
 */
export const PLACEHOLDER = new RegExp([BLANK_IN_BRACKETS, BLANK_IN_BRACES, BLANK_IN_ANGLES, BLANK_RULE].map(({ source }) => source).join('|'));
/** Every one of them in a text. Global, so for matchAll only. */
export const PLACEHOLDERS_IN_TEXT = new RegExp(PLACEHOLDER, 'g');

/** Punctuation that ends a sentence rather than an address: "see https://x.in/a." */
export const TRAILING_PUNCTUATION = /[.,!?;:)\]}]{1,10}$/;

/**
 * A URL slug: lowercase letters and digits in runs joined by single dashes.
 * Mirrors `@duncit/regex`'s `URL_SLUG` (server/src imports no `@duncit/*`
 * package — keep the two in step). Linear: no nested quantifier can overlap.
 */
export const URL_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A Mongo ObjectId as 24 lowercase hex characters. Anchored, one character class: linear. */
export const OBJECT_ID_HEX = /^[a-f0-9]{24}$/;

/** A product's barcode value: 1 to 64 printable characters, no spaces. Mirrors `@duncit/regex`'s `BARCODE`. */
export const BARCODE = /^[!-~]{1,64}$/;

/** A calendar day as YYYY-MM-DD. Anchored, fixed length: linear. */
export const YMD_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * An HTML tag, opening, closing or a comment, inside text that must stay plain
 * (a comment under a Learning video). `a < b` and `x > y` are not tags: a letter,
 * a slash or a bang must follow the `<`. Linear: the run stops at the next angle bracket.
 */
export const HTML_TAG_IN_TEXT = /<\/?[a-z!][^<>]*>/i;
