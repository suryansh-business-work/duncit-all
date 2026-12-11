import { z } from 'zod';

/** The push's limits; the server checks the same numbers before it sends. */
export const NOTIFY_LIMITS = { title: 65, body: 240 } as const;

export interface NotifyOutdatedMessages {
  required: string;
  tooLong: (max: number) => string;
}

const text = (max: number, m: NotifyOutdatedMessages) => z.string().trim().min(1, m.required).max(max, m.tooLong(max));

/** What everyone still on an older version reads, as a push and in their inbox. */
export const notifyOutdatedSchema = (m: NotifyOutdatedMessages) =>
  z.object({
    title: text(NOTIFY_LIMITS.title, m),
    body: text(NOTIFY_LIMITS.body, m),
  });

export type NotifyOutdatedValues = z.infer<ReturnType<typeof notifyOutdatedSchema>>;
