/** The SKU box: 60 characters, shown in capitals as it is saved. */
export const skuSlotProps = (index: number) => ({
  htmlInput: { maxLength: 60, style: { textTransform: 'uppercase' as const }, 'data-testid': `variant-${index}-sku` },
});
