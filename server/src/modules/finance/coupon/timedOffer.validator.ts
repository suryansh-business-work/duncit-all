import { z } from 'zod';
import { isValidObjectId } from 'mongoose';
import { OFFER_AUDIENCES } from './coupon.model';

/** The limits the console's form mirrors. A notification title or body past
 * these is cut off on a phone. */
export const TIMED_OFFER_LIMITS = {
  titleMax: 65,
  messageMax: 160,
  minMinutes: 1,
  maxMinutes: 30 * 24 * 60,
  membersMax: 500,
  requestKeyMin: 8,
  requestKeyMax: 64,
} as const;

const objectId = z.string().refine((id) => isValidObjectId(id), 'Pick from the list');
const text = (label: string, max: number) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} can be at most ${max} characters`);

/** What the notification says and who gets it. The coupon's own fields are
 * checked by `createCouponSchema`, the same rules the Coupons console uses. */
export const sendTimedOfferSchema = z
  .object({
    request_key: z.string().min(TIMED_OFFER_LIMITS.requestKeyMin).max(TIMED_OFFER_LIMITS.requestKeyMax),
    title: text('Title', TIMED_OFFER_LIMITS.titleMax),
    message: text('Message', TIMED_OFFER_LIMITS.messageMax),
    duration_minutes: z
      .number()
      .int()
      .min(TIMED_OFFER_LIMITS.minMinutes, 'The offer must run for at least 1 minute')
      .max(TIMED_OFFER_LIMITS.maxMinutes, 'The offer can run for at most 30 days'),
    audience: z.enum(OFFER_AUDIENCES),
    location_id: objectId.nullish(),
    member_ids: z
      .array(objectId)
      .max(TIMED_OFFER_LIMITS.membersMax, `Pick at most ${TIMED_OFFER_LIMITS.membersMax} members`)
      .nullish(),
  })
  .superRefine((offer, ctx) => {
    if (offer.audience === 'CITY' && !offer.location_id)
      ctx.addIssue({ code: 'custom', path: ['location_id'], message: 'Pick a city' });
    if (offer.audience === 'MEMBERS' && !offer.member_ids?.length)
      ctx.addIssue({ code: 'custom', path: ['member_ids'], message: 'Pick at least one member' });
  });

export type SendTimedOfferDTO = z.infer<typeof sendTimedOfferSchema>;
