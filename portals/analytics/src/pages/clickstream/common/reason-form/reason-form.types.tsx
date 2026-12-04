import { z } from 'zod';

/** The longest reason the audit log keeps in full. */
export const MAX_REASON = 500;
/** The shortest reason the server accepts. */
export const MIN_REASON = 3;

export interface ReasonMessages {
  required: string;
  tooLong: string;
}

/** Why someone is looking at one person's data, or changing what is collected — kept in the audit log. */
export const reasonSchema = (messages: ReasonMessages) =>
  z.object({
    reason: z.string().trim().min(MIN_REASON, messages.required).max(MAX_REASON, messages.tooLong),
  });

export type ReasonValues = z.infer<ReturnType<typeof reasonSchema>>;

export const EMPTY_REASON: ReasonValues = { reason: '' };
