/** `commissionGstTerms` as the server answers it: Finance's choice for GST on Duncit's seller commission. */
export interface CommissionGstTerms {
  charged: boolean;
  on_top: boolean;
  rate_pct: number;
}

/**
 * The line a seller reads under the commission field, in mWeb, the Partners
 * portal and the app. Null while no GST is charged on the commission, or before
 * the terms have loaded.
 */
export function commissionGstNote(terms: CommissionGstTerms | null | undefined) {
  if (!terms?.charged) return null;
  const key = terms.on_top
    ? 'partners.listProductsPage.commissionGstOnTop'
    : 'partners.listProductsPage.commissionGstIncluded';
  return { key, pct: terms.rate_pct, onTop: terms.on_top };
}
