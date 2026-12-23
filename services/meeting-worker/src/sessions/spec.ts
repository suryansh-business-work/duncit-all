import { z } from 'zod';

/** A Google Meet code link, optionally with its query (an invite may carry one). Nothing else is opened. */
export const MEET_URL = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\?.*)?$/;
export const SESSION_ID = /^[A-Za-z0-9_-]{6,64}$/;

export const sessionSpecSchema = z.object({
  id: z.string().regex(SESSION_ID, 'must be 6-64 letters, digits, _ or -'),
  meeting_url: z.string().regex(MEET_URL, 'must be a Google Meet link like https://meet.google.com/abc-defg-hij'),
  display_name: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[^\p{Cc}]+$/u, 'must not contain control characters'),
  max_minutes: z.number().int().min(5).max(240),
  segment_seconds: z.number().int().min(60).max(900),
  alone_minutes: z.number().int().min(1).max(60),
  admission_timeout_seconds: z.number().int().min(60).max(1800).default(600),
  consent_message: z.string().trim().max(500).default(''),
});

export type SessionSpec = z.infer<typeof sessionSpecSchema>;
