import { z } from 'zod';

/** One update to every follower — the server's bounds (clubWa.message.ts), checked again there. */
export const UPDATE_MIN = 10;
export const UPDATE_MAX = 500;

export interface FollowerMessageMessages {
  short: string;
  long: string;
  https: string;
}

const isHttps = (value: string) => URL.canParse(value) && new URL(value).protocol === 'https:';

export const followerMessageSchema = (m: FollowerMessageMessages) =>
  z.object({
    update: z.string().trim().min(UPDATE_MIN, m.short).max(UPDATE_MAX, m.long),
    link: z.string().trim().refine((value) => value === '' || isHttps(value), m.https),
  });

export type FollowerMessageForm = z.infer<ReturnType<typeof followerMessageSchema>>;

/** What the server takes: no link means the club's page. */
export const toFollowerMessageInput = (form: FollowerMessageForm): { update: string; link?: string } => (form.link ? { update: form.update, link: form.link } : { update: form.update });
