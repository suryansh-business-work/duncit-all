import { z } from 'zod';
import { PHONE_INTL_PLUS } from '@duncit/regex';

/** An https address, read by the URL parser rather than a pattern. */
export const isHttpsUrl = (value: string): boolean => URL.canParse(value) && new URL(value).protocol === 'https:';

/**
 * The forms that run a WhatsApp group. The server checks every value again
 * (crm/whatsapp/whatsapp.groups.ts); these only save a round trip.
 */

export interface GroupFormMessages {
  required: string;
  tooLong: (max: number) => string;
  https: string;
  phones: string;
}

/** One number a line; blank lines are dropped. */
export const phonesOf = (value: string): string[] =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** A number as typed, spaces and dashes left out. */
const digitsOf = (line: string): string => line.replaceAll(' ', '').replaceAll('-', '');

export const phonesSchema = (m: GroupFormMessages) =>
  z.object({
    value: z
      .string()
      .refine((value) => phonesOf(value).length > 0, m.required)
      .refine((value) => phonesOf(value).every((line) => PHONE_INTL_PLUS.test(digitsOf(line))), m.phones),
  });

export const postSchema = (m: GroupFormMessages) =>
  z
    .object({
      text: z.string().trim().max(4000, m.tooLong(4000)),
      image_url: z.string().trim().refine((value) => value === '' || isHttpsUrl(value), m.https),
    })
    .refine((post) => post.text !== '' || post.image_url !== '', { message: m.required, path: ['text'] });

export const createSchema = (m: GroupFormMessages) =>
  z.object({
    name: z.string().trim().min(1, m.required).max(100, m.tooLong(100)),
    phones: phonesSchema(m).shape.value,
  });

export type SingleValueForm = { value: string };
export type SingleKind = 'text' | 'description' | 'picture';

const LIMITS: Record<SingleKind, number> = { text: 100, description: 2048, picture: 2048 };

/** One value: a name or a description (needed, bounded) or a picture address (https). */
export const singleSchema = (m: GroupFormMessages, kind: SingleKind) =>
  z.object({
    value: z
      .string()
      .trim()
      .superRefine((value, ctx) => {
        if (kind === 'picture' && !isHttpsUrl(value)) ctx.addIssue({ code: 'custom', message: m.https });
        else if (value === '') ctx.addIssue({ code: 'custom', message: m.required });
        else if (value.length > LIMITS[kind]) ctx.addIssue({ code: 'custom', message: m.tooLong(LIMITS[kind]) });
      }),
  });
export type PostForm = z.infer<ReturnType<typeof postSchema>>;
export type CreateForm = z.infer<ReturnType<typeof createSchema>>;
