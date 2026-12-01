import { z } from 'zod';
import { differenceInCalendarDays, endOfDay, isSameDay, startOfDay } from 'date-fns';
import { DIGITS } from '@duncit/regex';
import type { Translator } from '@duncit/app-settings';
import { COMMISSION_COMPONENTS, type CommissionComponent, type CommissionOffer, type CommissionOfferInput } from '../queries';

/** The server's own limits on a campaign. */
export const OFFER_LIMITS = { nameMin: 3, nameMax: 80, descriptionMax: 600, discountMax: 100, podsMax: 100, maxDays: 366 } as const;

/** Numbers stay strings in the form, so an emptied field reads empty, not 0. */
export interface OfferFormValues {
  name: string;
  description: string;
  discount_pct: string;
  components: CommissionComponent[];
  pods_per_member: string;
  starts_on: Date | null;
  ends_on: Date | null;
  notify_email: boolean;
  notify_whatsapp: boolean;
}

export interface OfferFormProps {
  /** Null when creating a campaign. */
  offer: CommissionOffer | null;
  busy: boolean;
  /** A read-only seat sees the campaign but no save button (the server refuses its writes anyway). */
  readOnly?: boolean;
  errorMessage?: string | null;
  onSubmit: (input: CommissionOfferInput) => Promise<void> | void;
  onCancel: () => void;
}

/** A new campaign starts as the common one: nothing taken, on the next pod. */
export const BLANK_OFFER: OfferFormValues = {
  name: '',
  description: '',
  discount_pct: '100',
  components: [...COMMISSION_COMPONENTS],
  pods_per_member: '1',
  starts_on: null,
  ends_on: null,
  notify_email: true,
  notify_whatsapp: true,
};

/** Members were told about it: the discount, the charges and the start are fixed. */
export const isPromiseFixed = (offer: CommissionOffer | null): boolean => !!offer && offer.status !== 'DRAFT';

const wholeNumber = (max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(DIGITS, message)
    .refine((v) => Number(v) >= 1 && Number(v) <= max, { message });

/** The window's problem in words, or null when it is fine. */
function windowProblem(t: Translator['t'], starts: Date | null, ends: Date | null): string | null {
  if (!starts || !ends) return null;
  const days = differenceInCalendarDays(ends, starts);
  if (days < 0) return t('loyalty.commissionOffers.endBeforeStart');
  if (endOfDay(ends) < new Date()) return t('loyalty.commissionOffers.endPassed');
  return days >= OFFER_LIMITS.maxDays ? t('loyalty.commissionOffers.tooLong', { vars: { max: OFFER_LIMITS.maxDays } }) : null;
}

export const makeOfferSchema = (t: Translator['t'], offer: CommissionOffer | null = null) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(OFFER_LIMITS.nameMin, t('loyalty.commissionOffers.nameMin', { vars: { min: OFFER_LIMITS.nameMin } }))
        .max(OFFER_LIMITS.nameMax, t('loyalty.commissionOffers.nameMax', { vars: { max: OFFER_LIMITS.nameMax } })),
      description: z
        .string()
        .trim()
        .max(OFFER_LIMITS.descriptionMax, t('loyalty.commissionOffers.descriptionMax', { vars: { max: OFFER_LIMITS.descriptionMax } })),
      discount_pct: wholeNumber(OFFER_LIMITS.discountMax, t('loyalty.commissionOffers.discountInvalid')),
      components: z.array(z.enum(COMMISSION_COMPONENTS)).min(1, t('loyalty.commissionOffers.componentsRequired')),
      pods_per_member: wholeNumber(OFFER_LIMITS.podsMax, t('loyalty.commissionOffers.podsInvalid', { vars: { max: OFFER_LIMITS.podsMax } })),
      starts_on: z.date().nullable().refine((v) => v !== null, { message: t('loyalty.commissionOffers.startRequired') }),
      ends_on: z.date().nullable().refine((v) => v !== null, { message: t('loyalty.commissionOffers.endRequired') }),
      notify_email: z.boolean(),
      notify_whatsapp: z.boolean(),
    })
    .superRefine((v, ctx) => {
      const problem = windowProblem(t, v.starts_on, v.ends_on);
      if (problem) ctx.addIssue({ code: 'custom', path: ['ends_on'], message: problem });
      const floor = isPromiseFixed(offer) ? (offer?.pods_per_member ?? 1) : 1;
      if (Number(v.pods_per_member) < floor) {
        ctx.addIssue({
          code: 'custom',
          path: ['pods_per_member'],
          message: t('loyalty.commissionOffers.podsOnlyUp', { vars: { min: floor } }),
        });
      }
    });

/** Server campaign → form values. */
export function toOfferValues(offer: CommissionOffer | null): OfferFormValues {
  if (!offer) return BLANK_OFFER;
  return {
    name: offer.name,
    description: offer.description,
    discount_pct: String(offer.discount_pct),
    components: [...offer.components],
    pods_per_member: String(offer.pods_per_member),
    starts_on: new Date(offer.starts_at),
    ends_on: new Date(offer.ends_at),
    notify_email: offer.notify_email,
    notify_whatsapp: offer.notify_whatsapp,
  };
}

/** A picked day as an instant, keeping the stored instant when the day was not moved. */
function instantOf(day: Date, edge: (d: Date) => Date, stored?: string): string {
  return stored && isSameDay(day, new Date(stored)) ? stored : edge(day).toISOString();
}

/** Schema-valid form → mutation input: the whole of the first day to the whole of the last. */
export function toOfferInput(values: OfferFormValues, offer: CommissionOffer | null): CommissionOfferInput {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    discount_pct: Number.parseInt(values.discount_pct, 10),
    components: COMMISSION_COMPONENTS.filter((component) => values.components.includes(component)),
    pods_per_member: Number.parseInt(values.pods_per_member, 10),
    starts_at: instantOf(values.starts_on ?? new Date(), startOfDay, offer?.starts_at),
    ends_at: instantOf(values.ends_on ?? new Date(), endOfDay, offer?.ends_at),
    notify_email: values.notify_email,
    notify_whatsapp: values.notify_whatsapp,
  };
}
