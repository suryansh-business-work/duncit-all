/**
 * What a brand has set for the Pod Shop, and how it reads against a product's
 * own settings. Pure. Every field is null or blank until somebody sets it, and
 * an unset field leaves the product behaving exactly as it did before.
 */
export interface BrandPodShopPolicy {
  /** null: each product's own return window applies. */
  returns_allowed: boolean | null;
  return_window_days: number | null;
  /** Flat fee per parcel. null: the courier rate or the product's own charge. */
  delivery_fee: number | null;
  /** Goods value per parcel from which delivery is free. null: the product's own threshold. */
  free_delivery_min: number | null;
  /** Recorded for Finance only; no amount is worked out from it. */
  commission_returned_on_refund: boolean | null;
  customer_care_phone: string;
  customer_care_email: string;
}

export const unsetPolicy = (): BrandPodShopPolicy => ({
  returns_allowed: null,
  return_window_days: null,
  delivery_fee: null,
  free_delivery_min: null,
  commission_returned_on_refund: null,
  customer_care_phone: '',
  customer_care_email: '',
});

/** A stored policy (or none at all, on an older brand) as a complete one. */
export const policyOut = (stored: Partial<BrandPodShopPolicy> | null | undefined): BrandPodShopPolicy => {
  const blank = unsetPolicy();
  return {
    returns_allowed: stored?.returns_allowed ?? blank.returns_allowed,
    return_window_days: stored?.return_window_days ?? blank.return_window_days,
    delivery_fee: stored?.delivery_fee ?? blank.delivery_fee,
    free_delivery_min: stored?.free_delivery_min ?? blank.free_delivery_min,
    commission_returned_on_refund: stored?.commission_returned_on_refund ?? blank.commission_returned_on_refund,
    customer_care_phone: stored?.customer_care_phone ?? '',
    customer_care_email: stored?.customer_care_email ?? '',
  };
};

/** Days a buyer gets to return a product: the brand's rule when it has one, else the product's. 0 = none. */
export function effectiveReturnDays(productDays: unknown, policy?: BrandPodShopPolicy | null): number {
  if (policy?.returns_allowed === false) return 0;
  if (policy?.returns_allowed === true && policy.return_window_days) return policy.return_window_days;
  return Math.max(0, Math.floor(Number(productDays) || 0));
}

/** The goods value from which delivery is free: the brand's when set, else the product's. */
export const freeDeliveryFrom = (productThreshold: number | null | undefined, policy?: BrandPodShopPolicy | null) =>
  policy?.free_delivery_min ?? productThreshold ?? null;
