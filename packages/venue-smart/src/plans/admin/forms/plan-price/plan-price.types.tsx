import { z } from 'zod';
import type { PlanT } from '../../../copy';

/** The server's bounds for a yearly price, in rupees. */
export const PRICE_MAX_RUPEES = 1_000_000;

export const makePlanPriceSchema = (t: PlanT) => {
  const invalid = t('venuePlans.console.priceInvalid');
  return z.object({
    price: z.string().refine((value) => {
      const rupees = Number(value);
      return Number.isInteger(rupees) && rupees >= 1 && rupees <= PRICE_MAX_RUPEES;
    }, invalid),
  });
};

export type PlanPriceValues = z.infer<ReturnType<typeof makePlanPriceSchema>>;

export const planPriceDefaults = (paise: number): PlanPriceValues => ({ price: String(paise / 100) });
