import { z } from 'zod';
import { PHONE_E164 } from '@duncit/regex';
import type { Translate } from '@duncit/forms/schemas';

/** The caller and callee numbers Vobiz's records are narrowed to; '' = any. */
export interface NumberFilterValues {
  from: string;
  to: string;
}

export const NO_NUMBER_FILTER: NumberFilterValues = { from: '', to: '' };

/** Each number is optional; one that is given must be the full E.164 number Vobiz matches on. */
export const makeNumberFilterSchema = (t: Translate) => {
  const number = z
    .string()
    .trim()
    .refine((value) => value === '' || PHONE_E164.test(value), t('tech.calls.numberInvalid'));
  return z.object({ from: number, to: number });
};
