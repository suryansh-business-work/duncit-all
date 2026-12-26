import type { StoreCart } from '../../graphql/cart';

/** The basket has reached the amount this store delivers for free above. */
export const hasFreeDelivery = (cart: StoreCart): boolean => cart.free_shipping_above > 0 && cart.amount_to_free_shipping <= 0;
