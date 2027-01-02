import { z } from 'zod';
import { COUPON_CODE, DIGITS } from '@duncit/regex';
import type { Translator } from '@duncit/app-settings';
import type { CoinUserOption } from '../../duncit-coin/queries';
import type { SendTimedOfferInput } from '../queries';

/** The server's limits (`TIMED_OFFER_LIMITS`), checked here before it is asked. */
export const OFFER_LIMITS = { titleMax: 65, messageMax: 160, maxMinutes: 30 * 24 * 60, membersMax: 500 } as const;

export const UNIT_MINUTES = { MINUTES: 1, HOURS: 60, DAYS: 24 * 60 } as const;
export type DurationUnit = keyof typeof UNIT_MINUTES;

export interface OfferNotificationValues {
  title: string;
  message: string;
  code: string;
  discount_pct: string;
  duration: string;
  unit: DurationUnit;
  audience: 'ALL' | 'CITY' | 'MEMBERS';
  location_id: string;
  members: CoinUserOption[];
  per_user_limit: string;
  max_uses: string;
  min_order_amount: string;
}

export const BLANK_OFFER_NOTIFICATION: OfferNotificationValues = {
  title: '',
  message: '',
  code: '',
  discount_pct: '',
  duration: '',
  unit: 'HOURS',
  audience: 'ALL',
  location_id: '',
  members: [],
  per_user_limit: '1',
  max_uses: '',
  min_order_amount: '',
};

const wholeIn = (value: string, min: number, max: number) => DIGITS.test(value) && Number(value) >= min && Number(value) <= max;
/** Blank means "no limit"; anything else is a whole number from `min`. */
const optionalWhole = (value: string, min: number) => value === '' || wholeIn(value, min, Number.MAX_SAFE_INTEGER);

export const durationMinutes = (values: Pick<OfferNotificationValues, 'duration' | 'unit'>) =>
  Number(values.duration) * UNIT_MINUTES[values.unit];

export function makeOfferNotificationSchema(t: Translator['t']) {
  const text = (required: string, tooLong: string, max: number) => z.string().trim().min(1, required).max(max, tooLong);
  return z
    .object({
      title: text(
        t('loyalty.offerNotifications.titleRequired'),
        t('loyalty.offerNotifications.titleTooLong', { vars: { max: OFFER_LIMITS.titleMax } }),
        OFFER_LIMITS.titleMax
      ),
      message: text(
        t('loyalty.offerNotifications.messageRequired'),
        t('loyalty.offerNotifications.messageTooLong', { vars: { max: OFFER_LIMITS.messageMax } }),
        OFFER_LIMITS.messageMax
      ),
      code: z.string().trim().toUpperCase().regex(COUPON_CODE, t('loyalty.offerNotifications.codeInvalid')),
      discount_pct: z.string().trim().refine((v) => wholeIn(v, 1, 100), t('loyalty.offerNotifications.discountInvalid')),
      duration: z.string().trim(),
      unit: z.enum(['MINUTES', 'HOURS', 'DAYS']),
      audience: z.enum(['ALL', 'CITY', 'MEMBERS']),
      location_id: z.string(),
      members: z.array(z.custom<CoinUserOption>()).max(OFFER_LIMITS.membersMax, t('loyalty.offerNotifications.membersTooMany', { vars: { max: OFFER_LIMITS.membersMax } })),
      per_user_limit: z.string().trim().refine((v) => optionalWhole(v, 1), t('loyalty.offerNotifications.limitInvalid')),
      max_uses: z.string().trim().refine((v) => optionalWhole(v, 1), t('loyalty.offerNotifications.limitInvalid')),
      min_order_amount: z.string().trim().refine((v) => optionalWhole(v, 0), t('loyalty.offerNotifications.minOrderInvalid')),
    })
    .superRefine((offer, ctx) => {
      if (!DIGITS.test(offer.duration) || !wholeIn(String(durationMinutes(offer)), 1, OFFER_LIMITS.maxMinutes))
        ctx.addIssue({ code: 'custom', path: ['duration'], message: t('loyalty.offerNotifications.durationInvalid') });
      if (offer.audience === 'CITY' && !offer.location_id)
        ctx.addIssue({ code: 'custom', path: ['location_id'], message: t('loyalty.offerNotifications.cityRequired') });
      if (offer.audience === 'MEMBERS' && !offer.members.length)
        ctx.addIssue({ code: 'custom', path: ['members'], message: t('loyalty.offerNotifications.membersRequired') });
    });
}

const orNull = (value: string) => (value === '' ? null : Number(value));

export const toSendInput = (values: OfferNotificationValues, requestKey: string): SendTimedOfferInput => ({
  request_key: requestKey,
  title: values.title,
  message: values.message,
  code: values.code,
  discount_pct: Number(values.discount_pct),
  duration_minutes: durationMinutes(values),
  audience: values.audience,
  location_id: values.audience === 'CITY' ? values.location_id : null,
  member_ids: values.audience === 'MEMBERS' ? values.members.map((m) => m.id) : null,
  per_user_limit: orNull(values.per_user_limit),
  max_uses: orNull(values.max_uses),
  min_order_amount: orNull(values.min_order_amount),
});

export interface OfferNotificationFormProps {
  /** Called with checked values; the page confirms before anything is sent. */
  onSubmit: (values: OfferNotificationValues) => void;
  busy: boolean;
}
