import { PACK_WEIGHT } from '@duncit/regex';

import type { StoreCardOption } from '../../../graphql/catalog';

export interface PackRate {
  id: string;
  label: string;
  kilos: number;
  /** Whole rupees a kilo costs in this pack. */
  perKg: number;
  /** Cheaper a kilo than halfway between the dearest and the cheapest pack. */
  good: boolean;
  /** This pack's bar, as a percentage of the dearest one's. */
  width: number;
}

/** What a size's name says it weighs, in kilos; 0 when it names no weight. */
export function kilosOf(label: string): number {
  const match = PACK_WEIGHT.exec(label);
  if (!match) return 0;
  const amount = Number(match[1]);
  return match[2].toLowerCase() === 'g' ? amount / 1000 : amount;
}

/** What a kilo costs in each weighed pack, smallest pack first. Empty when fewer than two can be compared. */
export function packRates(options: StoreCardOption[]): PackRate[] {
  const weighed = options
    .map((option) => ({ id: option.variant_id, label: option.label, kilos: kilosOf(option.label), price: option.price }))
    .filter((pack) => pack.kilos > 0 && pack.price > 0)
    .sort((a, b) => a.kilos - b.kilos)
    .map(({ price, ...pack }) => ({ ...pack, perKg: Math.round(price / pack.kilos) }));
  if (weighed.length < 2) return [];
  const dearest = Math.max(...weighed.map((pack) => pack.perKg));
  const cheapest = Math.min(...weighed.map((pack) => pack.perKg));
  const middle = (dearest + cheapest) / 2;
  return weighed.map((pack) => ({ ...pack, good: pack.perKg < middle, width: Math.round((pack.perKg / dearest) * 100) }));
}
