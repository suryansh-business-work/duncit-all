/**
 * Whether the pod shop takes orders, as the server's `podShopOrdering` answers.
 * A closed shop, or a closed product, is view only: "Coming soon".
 */
export interface PodShopOrdering {
  open: boolean;
  /** Products still view only while the shop is open. */
  closed_product_ids: string[];
}

/** Held until the answer arrives, and if it fails: the server refuses a held order itself. */
export const SHOP_ORDERING_OPEN: PodShopOrdering = { open: true, closed_product_ids: [] };

/** Whether this product can be added to the cart and bought. */
export function canOrderProduct(ordering: PodShopOrdering, productId: string): boolean {
  return ordering.open && !ordering.closed_product_ids.includes(productId);
}

/** Whether a whole cart can be paid for: one view-only line holds the payment. */
export function canOrderAll(ordering: PodShopOrdering, productIds: readonly string[]): boolean {
  return ordering.open && productIds.every((id) => canOrderProduct(ordering, id));
}
