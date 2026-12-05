import { isSensitiveName } from '@microservices/mcp/catalog/sensitivity';
import { maskPhone } from '@modules/crm/marketing/crmAudience/crmAudience.contact';

/**
 * The one redaction every AiSensy body goes through before it is written
 * anywhere: the transport's debug lines and the `aisensy_api_logs` /
 * `aisensy_webhook_logs` collections.
 *
 *  - A credential is replaced, whatever it is nested under. The names are the
 *    MCP catalog's own rule (`apiKey`, `api_key`, `token`, `secret`, …) plus the
 *    headers that rule cannot know: AiSensy's Project API password header and
 *    the webhook secret header.
 *  - A phone number is masked to its last four digits: any value under a
 *    phone-like key, in any format, and any run of 10–19 digits inside other
 *    text (a number written in a message, a card typed into a reply).
 *  - A log body is cut to {@link LOG_BODY_LIMIT} characters, so one template
 *    list cannot bloat a collection that keeps 180 days of calls.
 */

export const REDACTED = '[redacted]';

/** 8 KB of JSON text per stored body. */
export const LOG_BODY_LIMIT = 8 * 1024;

/** Deeper than any AiSensy payload; a cycle-proof stop, not a real bound. */
const MAX_DEPTH = 12;

/** Credential names the shared word rule cannot catch (it splits on words; these are header names). */
const SECRET_KEYS = new Set(['authorization', 'cookie', 'setcookie', 'xaisensyprojectapipwd', 'xwebhooksecret', 'pwd']);

/** Keys whose value is a phone number however it is written — compared without case, `_` or `-`. */
const PHONE_KEYS = new Set([
  'destination',
  'phone',
  'phonenumber',
  'mobile',
  'mobilenumber',
  'whatsappnumber',
  'wanumber',
  'waid',
  'from',
  'to',
  'usernumber',
  'number',
  'msisdn',
  'recipient',
  'sender',
]);

/** A run of 10–19 digits, optionally after a `+`, not part of a longer run. */
const DIGIT_RUN = /(?<!\d)\+?\d{10,19}(?!\d)/g;

const normalised = (key: string): string => key.toLowerCase().replaceAll(/[^a-z0-9]/g, '');

const isSecretKey = (key: string): boolean => SECRET_KEYS.has(normalised(key)) || isSensitiveName(key);

const isPhoneKey = (key: string): boolean => PHONE_KEYS.has(normalised(key));

/** Text with every long digit run masked to its last four digits. */
export function maskDigits(text: string): string {
  return text.replaceAll(DIGIT_RUN, (run) => maskPhone(run));
}

/** A value under a phone-like key: a string or number is masked, anything else is read like any value. */
function phoneValue(value: unknown, depth: number): unknown {
  if (typeof value === 'string' || typeof value === 'number') return maskPhone(String(value));
  return redactValue(value, depth);
}

function redactEntry(key: string, value: unknown, depth: number): unknown {
  if (isSecretKey(key)) return REDACTED;
  if (isPhoneKey(key)) return phoneValue(value, depth);
  return redactValue(value, depth);
}

/**
 * A JSON-safe copy of `value` with every credential replaced and every phone
 * number masked, however deeply they are nested. Never throws.
 */
export function redactValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return maskDigits(value);
  if (typeof value === 'bigint') return value.toString();
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return '[nested]';
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) out[key] = redactEntry(key, entry, depth + 1);
  return out;
}

/** A body that arrived as text: read as JSON when it is JSON, so its keys are redacted too. */
function parsedText(text: string): unknown {
  const start = text.trimStart()[0];
  if (start !== '{' && start !== '[') return text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * A body as the logs store it: redacted, as JSON text, at most `limit`
 * characters (a cut body says how much was left out). Absent is empty.
 */
export function redactForLog(value: unknown, limit = LOG_BODY_LIMIT): string {
  if (value === undefined || value === null || value === '') return '';
  const source = typeof value === 'string' ? parsedText(value) : value;
  const redacted = redactValue(source);
  const text = typeof redacted === 'string' ? redacted : (JSON.stringify(redacted) ?? '');
  return text.length > limit ? `${text.slice(0, limit)}… [cut ${text.length - limit} chars]` : text;
}
