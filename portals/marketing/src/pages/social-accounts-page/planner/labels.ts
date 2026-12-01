import { z } from 'zod';
import type { Translate } from '@duncit/shell';

/** The server's own limits (social.calendar.settings.ts). */
export const LABEL_LIMITS = { perPost: 10, length: 40 } as const;

/** Each text once, whatever its capitals, trimmed and in the order given. */
export function uniqueTexts(list: readonly string[]): string[] {
  const seen = new Set<string>();
  return list
    .map((item) => item.trim())
    .filter((item) => {
      const key = item.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** A post's labels: not too many, and none too long. */
export const labelsSchema = (t: Translate) =>
  z
    .array(z.string().max(LABEL_LIMITS.length, t('marketing.planner.labelTooLong', { vars: { max: LABEL_LIMITS.length } })))
    .max(LABEL_LIMITS.perPost, t('marketing.planner.labelsTooMany', { vars: { max: LABEL_LIMITS.perPost } }));
