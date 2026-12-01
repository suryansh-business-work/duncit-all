import type { WxIssues } from './wx.errors';

/** Markup is refused, not stripped: what was typed is what visitors read. */
const MARKUP = /<[a-z!/?]/i;

export const hasMarkup = (text: string): boolean => MARKUP.test(text);

export const NO_MARKUP = 'Plain text only: no HTML.';

/** Plain words a person typed: trimmed, held to a length, and never markup. */
export function readText(raw: string, limits: { min?: number; max: number }, at: string, issues: WxIssues): string {
  const text = raw.trim();
  if (limits.min !== undefined && text.length < limits.min) issues.add(at, `At least ${limits.min} characters.`);
  if (text.length > limits.max) issues.add(at, `At most ${limits.max} characters; this has ${text.length}.`);
  if (hasMarkup(text)) issues.add(at, NO_MARKUP);
  return text;
}

export const isoOrNull = (moment: Date | string | null | undefined): string | null => (moment ? new Date(moment).toISOString() : null);

export function readPriority(value: number | null | undefined, current: number, issues: WxIssues): number {
  if (value === null || value === undefined) return current;
  if (!Number.isInteger(value) || value < 0 || value > 100) issues.add('priority', 'A whole number from 0 to 100.');
  return value;
}
