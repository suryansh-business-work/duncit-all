import { z } from 'zod';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';

export interface ToggleMessages {
  reasonRequired: string;
  reasonTooLong: string;
  untilRequired: string;
  untilFuture: string;
}

/**
 * Turning one switch on or off: why, and — for a temporary change — when it
 * goes back on its own. `now` is injected so the rule is testable.
 */
export const toggleSchema = (messages: ToggleMessages, now: () => Date = () => new Date()) =>
  z
    .object({
      reason: z.string().trim().min(MIN_REASON, messages.reasonRequired).max(MAX_REASON, messages.reasonTooLong),
      temporary: z.boolean(),
      until: z.date().nullable(),
    })
    .superRefine((values, ctx) => {
      if (!values.temporary) return;
      if (!values.until || Number.isNaN(values.until.getTime())) ctx.addIssue({ code: 'custom', path: ['until'], message: messages.untilRequired });
      else if (values.until.getTime() <= now().getTime()) ctx.addIssue({ code: 'custom', path: ['until'], message: messages.untilFuture });
    });

export type ToggleValues = z.infer<ReturnType<typeof toggleSchema>>;

export const EMPTY_TOGGLE: ToggleValues = { reason: '', temporary: false, until: null };

/** The change as the server's toggle input. */
export const toToggleInput = (key: string, enabled: boolean, values: ToggleValues) => ({
  key,
  enabled,
  reason: values.reason.trim(),
  expires_at: values.temporary && values.until ? values.until.toISOString() : null,
});
