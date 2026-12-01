import { OBJECT_ID } from '../simulator.constants';

/**
 * The last place a value passes before it is kept. The worker already redacts
 * what it reports (simulator/src/browser/redact.ts); this is the server's own
 * check, because the log must be safe whoever wrote to it.
 */

const SECRET_KEY = /pass|secret|token|otp|cookie|authorization|credential|cvv|api_?key|private_?key/i;

const PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g, '[redacted]'],
  [/\b(?:bearer|basic)\s+[\w.~+/=-]{8,}/gi, '[redacted]'],
  [/[\w.+-]{1,64}@[\w-]{2,64}(?:\.[\w-]{2,24}){1,4}/g, '[contact]'],
  [/\+?\d(?:[\s-]?\d){9,18}/g, '[number]'],
  [/\b[A-Za-z0-9_-]{48,}\b/g, '[redacted]'],
];

export function cleanText(raw: string, max: number): string {
  const text = PATTERNS.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), raw);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const MAX_KEYS = 20;

/** An id is kept whole: its digits are not a phone number, and a log that lost who it was about is no log. */
const cleanValue = (value: string): string => (OBJECT_ID.test(value) ? value : cleanText(value, 300));

/** Flat, short, and without anything named like a secret. */
export function cleanData(raw: Record<string, unknown>): Record<string, string | number | boolean> {
  const data: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(raw).slice(0, MAX_KEYS)) {
    const name = key.replaceAll(/[.$]/g, '_').slice(0, 40);
    if (SECRET_KEY.test(key)) data[name] = '[redacted]';
    else if (typeof value === 'string') data[name] = cleanValue(value);
    else if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) data[name] = value;
  }
  return data;
}
