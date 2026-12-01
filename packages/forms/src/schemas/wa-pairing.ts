import { isPhoneE164 } from '@duncit/regex';
import { z } from 'zod';

import type { Translate } from './translate';

/** What a person may type between the digits of a number. */
const SEPARATORS = new Set([' ', '-', '(', ')', '.', '+']);

const digitsOf = (value: string): string => [...value].filter((char) => !SEPARATORS.has(char)).join('');

/**
 * Linking a WhatsApp account with its phone number instead of the QR (CRM › Tools › WhatsApp Lead
 * Generator): the number with its country code, given back as its digits. The server checks it again.
 * Shared by the CRM portal and the Duncit CRM app, so both refuse the same values with the same sentence.
 */
export const makeWaPairingSchema = (t: Translate) =>
  z.object({
    phone: z
      .string()
      .trim()
      .min(1, t('crmWaGen.accounts.phoneRequired'))
      .transform(digitsOf)
      .refine((digits) => isPhoneE164(`+${digits}`), t('crmWaGen.accounts.phoneInvalid')),
  });

export type WaPairingValues = z.infer<ReturnType<typeof makeWaPairingSchema>>;
