import { z } from 'zod';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';

/** The word a person types to start a deletion. A token compared exactly, not copy to translate. */
export const CONFIRM_WORD = 'DELETE';

export interface DeleteConfirmMessages {
  wordMismatch: string;
  reasonRequired: string;
  reasonTooLong: string;
}

/** Typing DELETE exactly, and saying why — the audit log keeps the reason with the report. */
export const deleteConfirmSchema = (messages: DeleteConfirmMessages) =>
  z.object({
    word: z.string().refine((value) => value.trim() === CONFIRM_WORD, messages.wordMismatch),
    reason: z.string().trim().min(MIN_REASON, messages.reasonRequired).max(MAX_REASON, messages.reasonTooLong),
  });

export type DeleteConfirmValues = z.infer<ReturnType<typeof deleteConfirmSchema>>;

export const EMPTY_CONFIRM: DeleteConfirmValues = { word: '', reason: '' };
