import { z } from 'zod';
import { EMAIL, PHONE_NUMBER, toDigits } from '@duncit/regex';

import { requiredRule } from '../../lib/validation';

type Translate = (key: string) => string;

const isContact = (value: string): boolean => EMAIL.test(value) || PHONE_NUMBER.test(toDigits(value).slice(-10));

/** Mirrors the server's `StoreClaimOfferInput`. */
export const makeOfferSchema = (t: Translate) =>
  z.object({
    name: requiredRule(t, 'ecommStore.offer.nameRequired', 80),
    contact: z.string().trim().refine(isContact, t('ecommStore.offer.contactInvalid')),
    whatsapp_ok: z.boolean(),
    email_ok: z.boolean(),
  });

export type OfferValues = z.infer<ReturnType<typeof makeOfferSchema>>;

/** Both permission boxes start empty: a yes is only ever the shopper's own. */
export const BLANK_OFFER: OfferValues = { name: '', contact: '', whatsapp_ok: false, email_ok: false };
