import { z } from 'zod';

/** The most the browser takes in one go. */
export const TEXT_MAX = 2_000;

export interface TypeTextMessages {
  required: string;
  tooLong: string;
}

export const typeTextSchema = (messages: TypeTextMessages) => z.object({ text: z.string().min(1, messages.required).max(TEXT_MAX, messages.tooLong) });

export type TypeTextValues = z.infer<ReturnType<typeof typeTextSchema>>;

export const BLANK_TEXT: TypeTextValues = { text: '' };
