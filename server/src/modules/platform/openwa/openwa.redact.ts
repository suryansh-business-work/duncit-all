/**
 * What may leave the server from a gateway answer. Credentials never do: a webhook's secret, an
 * integration's verify token, a proxy URL with its password, any API key. Inline media never does
 * either (it is base64 an AI client cannot use and the person did not ask to send there): a long
 * string becomes a marker that says how long it was. Big lists are cut, and the cut is reported.
 */

const SECRET_KEY = /secret|password|passwd|token|api[-_]?key|authorization|cookie|proxy|private[-_]?key|credential/i;
/** Keys that look secret by name but only describe one; kept. */
const NOT_SECRET = new Set(['tokenCount', 'hasSecret', 'hasApiKey', 'secretSet', 'proxyType', 'proxyEnabled']);
/** A string past this is inline media or a dump, not an answer. */
export const LONG_STRING = 4_000;
/** A list past this is cut; the caller pages for the rest. */
export const LIST_MAX = 200;
const DEPTH_MAX = 12;

export interface Redaction {
  value: unknown;
  /** What was taken out, for the evidence reasons. */
  notes: string[];
}

function scrub(value: unknown, depth: number, notes: Set<string>): unknown {
  if (typeof value === 'string') {
    if (value.length <= LONG_STRING) return value;
    notes.add('Inline media or long text was left out; open it in the Tech portal or the CRM.');
    return { omitted: true, characters: value.length };
  }
  if (value === null || typeof value !== 'object') return value;
  if (depth >= DEPTH_MAX) {
    notes.add('A deeply nested part of the answer was left out.');
    return { omitted: true };
  }
  if (Array.isArray(value)) {
    if (value.length > LIST_MAX) notes.add(`A list of ${value.length} was cut to ${LIST_MAX}; page for the rest.`);
    return value.slice(0, LIST_MAX).map((item) => scrub(item, depth + 1, notes));
  }
  return scrubObject(value, depth, notes);
}

const isSecretKey = (key: string): boolean => SECRET_KEY.test(key) && !NOT_SECRET.has(key);

function scrubObject(value: object, depth: number, notes: Set<string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    const filled = item !== null && item !== undefined && item !== '';
    if (isSecretKey(key) && filled) {
      out[key] = '[redacted]';
      notes.add('Credentials in the answer were redacted.');
    } else {
      out[key] = isSecretKey(key) ? item : scrub(item, depth + 1, notes);
    }
  }
  return out;
}

/** The answer as it may be shown, with what was taken out. */
export function redact(value: unknown): Redaction {
  const notes = new Set<string>();
  const clean = scrub(value, 0, notes);
  return { value: clean, notes: [...notes] };
}

/** An input as it may be kept in the audit log: credentials and long values out, short. */
export function auditSummary(input: Record<string, unknown>): string {
  return JSON.stringify(redact(input).value).slice(0, 1_000);
}
