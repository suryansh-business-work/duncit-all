import { z } from 'zod';

import { rupeesToPaise } from './money';

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

const wholeRupees = (value: string) => value === '' || rupeesToPaise(value) !== null;

/** Whole rupees, or nothing (the server then uses its default). */
export const optionalRupees = (t: Translate) =>
  z
    .string()
    .trim()
    .refine(wholeRupees, { error: t('venueSmartPos.common.amountRule') });

/** Whole rupees that must be typed. */
export const requiredRupees = (t: Translate) =>
  z
    .string()
    .trim()
    .min(1, { error: t('venueSmartPos.common.amountRequired') })
    .refine(wholeRupees, { error: t('venueSmartPos.common.amountRule') });

/** A short reason the server keeps with the change (POS_LIMITS.reason). */
export const REASON_MAX = 200;
export const reasonText = (t: Translate) =>
  z
    .string()
    .trim()
    .min(1, { error: t('venueSmartPos.common.reasonRequired') })
    .max(REASON_MAX, { error: t('venueSmartPos.common.tooLong', { vars: { max: REASON_MAX } }) });
