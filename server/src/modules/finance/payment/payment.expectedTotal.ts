import { GraphQLError } from 'graphql';

const REFRESH = 'Refresh it to see the new total, then pay.';
/** A cart keeps the price from when the item was added, so a refresh alone does not move it. */
export const CART_REFRESH = 'Refresh it. If the total stays the same, remove the item from your cart and add it again.';

/**
 * A price that moved since the buyer saw it (a changed ticket price, a coupon
 * that ran out, coins spent elsewhere) is shown again, never just charged. An
 * app from before `expected_total` sends none and is charged the server's
 * price, as always. `fix` tells the buyer how to see the new total.
 */
export function assertTotalAsShown(total: number, shown?: number | null, fix = REFRESH): void {
  if (shown === null || shown === undefined || Math.abs(total - shown) < 0.01) return;
  throw new GraphQLError(`The total has changed since you opened this page. ${fix}`, {
    extensions: { code: 'TOTAL_CHANGED', total },
  });
}
