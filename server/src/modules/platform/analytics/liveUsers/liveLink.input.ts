import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { isValidObjectId } from 'mongoose';
import { LIVE_RANGES } from './liveUsers.window';
import { LIVE_PLATFORM_FILTERS } from './liveUsers.place';
import { LIVE_LINK_ACCESS } from './liveLink.model';

/**
 * What a new dashboard share link may say. The same limits as the dialog's
 * schema (@duncit/forms `makeLiveLinkSchema`: LIVE_LINK_* constants) — the
 * server never trusts the form to have checked them.
 */
export const LABEL_MAX = 80;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 100;
export const EXPIRY_MIN_DAYS = 1;
export const EXPIRY_MAX_DAYS = 90;

/** A location id is a Location's ObjectId (24 hex characters). */
const isLocationId = (value: string) => value.length === 24 && isValidObjectId(value);

export const liveFilterSchema = z
  .object({
    range: z.enum(LIVE_RANGES).nullish(),
    country: z.string().trim().max(80).nullish(),
    state: z.string().trim().max(80).nullish(),
    location_id: z.string().trim().refine(isLocationId, 'location_id must be a Location id').nullish(),
    platform: z.enum(LIVE_PLATFORM_FILTERS).nullish(),
  })
  .strict();

export type LiveFilterInput = z.infer<typeof liveFilterSchema>;

export const liveLinkInputSchema = z
  .object({
    label: z.string().trim().min(1, 'label is required').max(LABEL_MAX, `label is at most ${LABEL_MAX} characters`),
    access: z.enum(LIVE_LINK_ACCESS),
    password: z.string().max(PASSWORD_MAX, `password is at most ${PASSWORD_MAX} characters`).nullish(),
    expires_in_days: z
      .number()
      .int('expires_in_days must be a whole number')
      .min(EXPIRY_MIN_DAYS, `expires_in_days is ${EXPIRY_MIN_DAYS} to ${EXPIRY_MAX_DAYS}`)
      .max(EXPIRY_MAX_DAYS, `expires_in_days is ${EXPIRY_MIN_DAYS} to ${EXPIRY_MAX_DAYS}`),
    filter: liveFilterSchema.nullish(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const password = data.password ?? '';
    if (data.access === 'PASSWORD' && password.length < PASSWORD_MIN) {
      ctx.addIssue({ code: 'custom', path: ['password'], message: `password needs at least ${PASSWORD_MIN} characters` });
    }
    if (data.access !== 'PASSWORD' && password.length > 0) {
      ctx.addIssue({ code: 'custom', path: ['password'], message: 'password is only for PASSWORD links' });
    }
  });

export type LiveLinkInput = z.infer<typeof liveLinkInputSchema>;

/** Parse or refuse with every problem named, as a BAD_USER_INPUT the dialog shows field by field. */
export function parseOrRefuse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value ?? {});
  if (parsed.success) return parsed.data;
  const fields = parsed.error.issues.map((issue) => ({ field: issue.path.join('.') || 'input', message: issue.message }));
  throw new GraphQLError(fields.map((f) => `${f.field}: ${f.message}`).join('; '), {
    extensions: { code: 'BAD_USER_INPUT', fields },
  });
}
