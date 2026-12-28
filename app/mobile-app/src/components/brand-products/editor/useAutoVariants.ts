import { useEffect, useRef } from 'react';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { generateVariants, type ProductListingValues } from '@duncit/forms/schemas';

export const AUTO_VARIANTS_DELAY_MS = 300;

/**
 * Rebuilds the variants, a moment after the options change, as every
 * combination of them. Nothing happens while no option is complete, so
 * variants added by hand stay, nor on the first render, so a saved listing
 * keeps its own. Web twin: useAutoVariants in `@duncit/brand-studio`.
 */
export function useAutoVariants({
  control,
  getValues,
  setValue,
}: UseFormReturn<ProductListingValues, unknown, ProductListingValues>) {
  const options = useWatch({ control, name: 'options' });
  const key = JSON.stringify(options);
  const seen = useRef(key);

  useEffect(() => {
    if (seen.current === key) return;
    seen.current = key;
    const current = getValues('options');
    if (!current.some((option) => option.name.trim() && option.values.length > 0)) return;
    const timer = setTimeout(
      () => setValue('variants', generateVariants(current, getValues('variants'))),
      AUTO_VARIANTS_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [key, getValues, setValue]);
}
