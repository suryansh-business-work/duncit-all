import { z } from 'zod';
import type { Translate } from './shared';

/** The longest id a filter box takes; the server matches it exactly. */
export const FILTER_TEXT_MAX = 200;

/** A picked moment, or none. A half-typed date is refused rather than ignored. */
export const optionalDate = (t: Translate) => z.date({ error: t('openwa.form.badDate') }).nullable();

/** An optional exact-match box. */
export const optionalText = (t: Translate) => z.string().trim().max(FILTER_TEXT_MAX, t('openwa.form.tooLong', { vars: { max: FILTER_TEXT_MAX } }));

/** "Until" has to come after "since" when both are picked: the check, then the issue it raises on Until. */
export const untilAfterSince = (values: { since: Date | null; until: Date | null }): boolean => !values.since || !values.until || values.until > values.since;
export const untilIssue = (t: Translate) => ({ message: t('openwa.form.untilBeforeSince'), path: ['until'] });

/** An empty box means "any", so it is left out of the filter. */
export const orUndefined = (text: string): string | undefined => text.trim() || undefined;
