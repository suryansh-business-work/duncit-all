import { z } from 'zod';

/** The longest note the server keeps with a review. */
export const REVIEW_NOTE_MAX = 500;

export const reviewSchema = (messages: { noteTooLong: string }) =>
  z.object({ note: z.string().trim().max(REVIEW_NOTE_MAX, messages.noteTooLong) });

export type ReviewForm = z.infer<ReturnType<typeof reviewSchema>>;

export const BLANK_REVIEW: ReviewForm = { note: '' };
