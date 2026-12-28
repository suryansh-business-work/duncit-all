/**
 * What a buyer must be told about a Pod Shop product before paying: how long it
 * is good for, whether it can come back, and an MRP only when it is the MRP of
 * the very thing they picked. mWeb and native read the same rules from here.
 */

interface MrpHolder {
  mrp?: number | null;
}

/**
 * The MRP to strike through beside `price`, or 0 for none. A variant is only
 * ever compared with its OWN MRP: another variant's price is not an MRP, and a
 * product-level MRP belongs to a product without variants.
 */
export function struckMrp(
  product: MrpHolder | null | undefined,
  variant: MrpHolder | null | undefined,
  price: number,
): number {
  const mrp = Number((variant ?? product)?.mrp) || 0;
  return mrp > price ? mrp : 0;
}

export interface ProductTermsInput {
  expiry_date?: string | null;
  return_window_days?: number | null;
}

export interface ProductTermsFormat {
  t: (key: string, options?: { vars: Record<string, string | number> }) => string;
  /** The surface's own date formatter; '' for a date it cannot read. */
  formatDate: (iso: string) => string;
}

/** The label/value rows for best-before (when the product has one) and returns
 * (always: "cannot be returned" is a term too). */
export function productTermRows(
  product: ProductTermsInput,
  { t, formatDate }: ProductTermsFormat,
): { label: string; value: string }[] {
  const bestBefore = product.expiry_date ? formatDate(product.expiry_date) : '';
  const days = Math.max(0, Math.floor(Number(product.return_window_days) || 0));
  const returns =
    days > 0
      ? t(days === 1 ? 'mweb.productDetailPage.returnWithinOneDay' : 'mweb.productDetailPage.returnWithinDays', {
          vars: { days },
        })
      : t('mweb.productDetailPage.notReturnable');
  return [
    ...(bestBefore ? [{ label: t('mweb.productDetailPage.bestBefore'), value: bestBefore }] : []),
    { label: t('mweb.productDetailPage.returns'), value: returns },
  ];
}
