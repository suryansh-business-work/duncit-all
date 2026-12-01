import type { StoreArea } from './store';
import type { WxItem, WxValues } from './types';

/** What one item says to this visitor, and which variant of an A/B test that is. */
export interface Resolved {
  values: WxValues;
  variant: string | null;
}

type Variant = WxItem['variants'][number];

/** The variant a number from 0 to 1 falls on, by the shares the variants were given. */
export function pickVariant(variants: readonly Variant[], unit: number): Variant {
  const total = variants.reduce((sum, variant) => sum + variant.weight, 0);
  let left = unit * total;
  for (const variant of variants) {
    left -= variant.weight;
    if (left < 0) return variant;
  }
  return variants[0];
}

/** The variant of one campaign, the same for all of its components in this page view. */
export type VariantMemory = (item: WxItem) => Resolved;

/**
 * Keeps one visitor on one variant of a campaign. It is remembered between
 * visits only while `mayRemember` says so (analytics consent); otherwise it
 * lasts for the page view.
 */
export function variantMemory(store: StoreArea, mayRemember: () => boolean, random: () => number): VariantMemory {
  const picked = new Map<string, string>();

  return (item) => {
    if (item.variants.length === 0) return { values: item.values, variant: null };
    const storeKey = `variant:${item.entity_id}`;
    const known = picked.get(item.entity_id) ?? (mayRemember() ? store.get(storeKey) : null);
    const variant = item.variants.find((one) => one.key === known) ?? pickVariant(item.variants, random());
    picked.set(item.entity_id, variant.key);
    if (mayRemember()) store.set(storeKey, variant.key);
    return { values: variant.values, variant: variant.key };
  };
}
