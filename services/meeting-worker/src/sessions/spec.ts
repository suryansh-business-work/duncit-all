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
  /** When the meeting is due. The waits below count from it; without it, from when the worker was asked. */
  starts_at: z.iso.datetime({ offset: true }).optional(),
  /** How long to wait for a first person; alone_minutes when not sent. */
  wait_minutes: z.number().int().min(1).max(60).optional(),
  /** Leave after this much silence; 0 turns the rule off. */
  silence_minutes: z.number().int().min(0).max(120).default(0),
  silence_warning_minutes: z.number().int().min(0).max(10).default(1),
  /** Posted in the chat before leaving for silence. */
  silence_message: z.string().trim().max(500).default(''),
});

export type SessionSpec = z.infer<typeof sessionSpecSchema>;
