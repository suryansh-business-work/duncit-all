import { toBrandFormValues, toBrandSaveInput, type BrandFormValues } from '@duncit/forms/schemas';
import type { EcommBrand } from './queries';

/**
 * The brand wizard's rules live in `@duncit/forms/schemas` — the native Brand
 * Studio validates the same brand with them. This module keeps the names the
 * wizard's call sites already use.
 */
export { blankBrand, makeBrandSchema, type BrandFormValues } from '@duncit/forms/schemas';

export function toFormValues(brand: EcommBrand | null | undefined, accountEmail: string): BrandFormValues {
  return toBrandFormValues(brand, accountEmail);
}

export const toSaveInput = toBrandSaveInput;
