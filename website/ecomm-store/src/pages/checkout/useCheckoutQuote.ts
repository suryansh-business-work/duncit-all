import { useEffect, useRef } from 'react';
import { useQuery } from '@apollo/client/react';

import { useCart } from '../../app/providers/CartProvider';
import { useStoreSession } from '../../app/providers/SessionProvider';
import { MY_COIN_BALANCE } from '../../graphql/account';
import { CHECKOUT_QUOTE } from '../../graphql/cart';
import { logFailure } from '../../lib/log';
import type { CheckoutControls } from './useCheckoutState';

/**
 * The live price of this checkout. It re-asks the server whenever the pincode,
 * the payment method, the coupon on the cart or the coins toggle changes, so
 * the total on screen is always the total that will be charged.
 */
export function useCheckoutQuote(controls: CheckoutControls) {
  const { cartToken, cart } = useCart();
  const { signedIn } = useStoreSession();
  const { state, autoshipId } = controls;
  const coins = useQuery(MY_COIN_BALANCE, { skip: !signedIn });
  const balance = Math.floor(coins.data?.myCoinBalance.balance ?? 0);
  const quote = useQuery(CHECKOUT_QUOTE, {
    variables: {
      input: {
        cart_token: cartToken,
        pincode: state.address?.pincode,
        payment_method: state.method,
        coupon_code: cart?.coupon_code || undefined,
        redeem_coins: state.useCoins ? balance : 0,
        email: state.contact?.email,
        autoship_id: autoshipId,
      },
    },
    skip: !cart || cart.item_count === 0,
    fetchPolicy: 'cache-and-network',
  });
  // The server prices its own cart, so a quantity changed here is not in the question asked: ask it again.
  const { refetch } = quote;
  const goods = cart?.lines.map((line) => `${line.product_id}:${line.variant_id}:${line.quantity}`).join() ?? '';
  const priced = useRef(goods);
  useEffect(() => {
    const changed = priced.current !== '' && goods !== '' && priced.current !== goods;
    priced.current = goods;
    if (changed) refetch().catch(logFailure('checkout', 'quote'));
  }, [goods, refetch]);
  return {
    quote: (quote.data ?? quote.previousData)?.storeCheckoutQuote ?? null,
    loading: quote.loading,
    error: quote.error,
    coinBalance: balance,
    refetchCoins: () => coins.refetch(),
  };
}

export type CheckoutQuoteState = ReturnType<typeof useCheckoutQuote>;
