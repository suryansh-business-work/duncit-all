import type { IStoreProductVariant } from './storeProduct.model';
import { slugify } from './store.shared';

/** What parts one version's label, and the name of what they differ by: "Colour / Size", "Maroon / M". */
const SEPARATOR = ' / ';

type Variants = readonly Pick<IStoreProductVariant, 'option_label'>[];

const partsOf = (text: string): string[] => String(text ?? '').split(SEPARATOR).map((part) => part.trim());

/**
 * What a product's versions differ by, one name each. "Colour / Size" is two
 * only when every label has two parts; anything else stays the one name it was
 * typed as, so a label that just has a slash in it is never cut up.
 */
export function axesOf(variant_option: string, variants: Variants): string[] {
  const names = partsOf(variant_option);
  const whole = names.length > 1 && names.every(Boolean) && variants.every((v) => partsOf(v.option_label).length === names.length);
  return whole ? names : [variant_option];
}

/** One version's value for each thing the versions differ by. */
export function optionValuesOf(axes: readonly string[], label: string): { name: string; value: string }[] {
  if (axes.length === 1) return [{ name: axes[0], value: label }];
  const parts = partsOf(label);
  return axes.map((name, index) => ({ name, value: parts[index] }));
}

/** The picker's rows: each thing the versions differ by, with its values in the order they were listed. */
export function optionsOf(variant_option: string, variants: Variants): { name: string; values: string[] }[] {
  if (variants.length === 0) return [];
  const axes = axesOf(variant_option, variants);
  const values = variants.map((v) => optionValuesOf(axes, v.option_label));
  return axes.map((name, index) => ({ name, values: [...new Set(values.map((v) => v[index].value))] }));
}

/** A colour is what a photo shows: one size's photos stand for the same colour in every other size. */
const COLOUR = /^colou?r$/i;

/** A version's own photos, or those of another version in the same colour. */
export function photosOf(variant_option: string, variants: readonly Pick<IStoreProductVariant, 'option_label' | 'images'>[], variant: Pick<IStoreProductVariant, 'option_label' | 'images'>): string[] {
  const own = variant.images ?? [];
  if (own.length > 0) return own;
  const axes = axesOf(variant_option, variants);
  const colour = (v: Pick<IStoreProductVariant, 'option_label'>) => optionValuesOf(axes, v.option_label).find((o) => COLOUR.test(o.name))?.value;
  const wanted = colour(variant);
  if (!wanted) return own;
  return variants.find((v) => colour(v) === wanted && (v.images ?? []).length > 0)?.images ?? own;
}

/** "3 kg", "Small (350 ml)": how much is in the pack, which is no size to filter clothes and toys by. */
const PACK = /\d\s*(kg|g|ml|l)\b/i;

/** The values a product's own versions give a filter named like what they differ by ("Colour", "Size"). */
export function variantFacetValues(facetSlug: string, variant_option: string, variants: Variants): { label: string; slug: string }[] {
  const option = optionsOf(variant_option, variants).find((o) => slugify(o.name) === facetSlug);
  return (option?.values ?? []).filter((label) => label && !PACK.test(label)).map((label) => ({ label, slug: slugify(label) }));
}
