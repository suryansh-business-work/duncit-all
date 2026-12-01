import { z } from 'zod';

export const BRIEF_MAX = 1000;

export const requestSchema = (messages: { briefTooLong: string }) =>
  z.object({ brief: z.string().trim().max(BRIEF_MAX, messages.briefTooLong), language: z.enum(['en', 'hi']) });

export type RequestForm = z.infer<ReturnType<typeof requestSchema>>;

export const BLANK_REQUEST: RequestForm = { brief: '', language: 'en' };
