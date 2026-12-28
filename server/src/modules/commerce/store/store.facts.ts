import { listingOf } from './store.product';
import type { IStoreListing } from './store.listing.model';

/**
 * The facts a product page must state before a new product may be published.
 * A product already on the store stays there without them and is flagged as
 * incomplete, so the operator can fill them in.
 */
export const STORE_FACT_KEYS = [
  'seller',
  'manufacturer',
  'country_of_origin',
  'importer',
  'net_quantity',
  'best_before',
  'customer_care',
  'return_shipping',
] as const;

export type StoreFactKey = (typeof STORE_FACT_KEYS)[number];

/** How each missing fact is named in the message that stops a publish. */
const FACT_NAME: Record<StoreFactKey, string> = {
  seller: 'the seller’s name and address',
  manufacturer: 'the manufacturer’s name and address',
  country_of_origin: 'the country of origin',
  importer: 'the importer’s name and address',
  net_quantity: 'the net quantity',
  best_before: 'the best before date or shelf life',
  customer_care: 'the customer care contact',
  return_shipping: 'who pays for return shipping',
};

const HOME_COUNTRY = 'india';

type FactsLike = { shelf_life_days?: number | null; store?: IStoreListing | null };

/** Which required facts are still blank. The importer only counts for goods made abroad. */
export function factsMissing(p: FactsLike): StoreFactKey[] {
  const listing = listingOf(p);
  const { facts } = listing;
  const origin = facts.country_of_origin.toLowerCase();
  const notNeeded: Partial<Record<StoreFactKey, boolean>> = {
    importer: origin === '' || origin === HOME_COUNTRY,
    best_before: Number(p.shelf_life_days) > 0,
    return_shipping: !listing.returnable,
  };
  return STORE_FACT_KEYS.filter((key) => !facts[key] && !notNeeded[key]);
}

export const factNames = (keys: readonly StoreFactKey[]) => keys.map((key) => FACT_NAME[key]);
