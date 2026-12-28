import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';

import { ADD_TO_CART, APPLY_COUPON, SET_CART_QTY, STORE_CART, type StoreCart } from '../../graphql/cart';
import { ADD_COMBO, REMOVE_COMBO } from '../../graphql/combos';
import { getCartToken } from '../../lib/cartToken';
import { useBrowserState } from '../../lib/hydration';
import { useStoreT } from '../../i18n';

interface AddToCartOptions {
  /** `false` when the caller shows the result itself (a product card's notice). The first product in an empty cart opens it all the same. */
  openDrawer?: boolean;
}

interface CartValue {
  cart: StoreCart | null;
  loading: boolean;
  cartToken: string;
  /** Adds `qty` more and, unless told otherwise, opens the cart drawer on success. */
  addToCart: (productId: string, variantId: string, qty: number, options?: AddToCartOptions) => Promise<boolean>;
  /** Adds one full set of a combo and opens the drawer. */
  addCombo: (comboId: string) => Promise<boolean>;
  /** Takes one set of a combo out, with the units that belong to it. */
  removeCombo: (comboId: string) => Promise<boolean>;
  setQty: (productId: string, variantId: string, qty: number) => Promise<boolean>;
  /** Apply (or, with '', remove) a coupon. Resolves to the server's refusal, if any. */
  applyCoupon: (code: string) => Promise<string | null>;
  /** Replace the cached cart with one a mutation elsewhere answered with. */
  replaceCart: (next: StoreCart) => void;
  drawerOpen: boolean;
  /** The drawer opened because something was just added. */
  justAdded: boolean;
  setDrawerOpen: (open: boolean) => void;
  /** The last change, read out by the polite live region in the layout. */
  announcement: string;
}

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { t } = useStoreT();
  const client = useApolloClient();
  // No token on the server: one minted there would be every visitor's cart.
  const [cartToken] = useBrowserState(getCartToken, '');
  const [drawer, setDrawer] = useState({ open: false, added: false });
  const [announcement, setAnnouncement] = useState('');
  const { data, loading } = useQuery(STORE_CART, { variables: { cart_token: cartToken }, skip: !cartToken });
  const isEmpty = (data?.storeCart.item_count ?? 0) === 0;

  const setDrawerOpen = useCallback((open: boolean) => setDrawer({ open, added: false }), []);

  const showAdded = useCallback(() => {
    setAnnouncement(t('ecommStore.cart.added'));
    setDrawer({ open: true, added: true });
  }, [t]);

  const replaceCart = useCallback(
    (next: StoreCart) => {
      client.writeQuery({ query: STORE_CART, variables: { cart_token: cartToken }, data: { storeCart: next } });
    },
    [client, cartToken],
  );

  const addToCart = useCallback(
    async (productId: string, variantId: string, qty: number, options?: AddToCartOptions) => {
      try {
        const variables = { cart_token: cartToken, product_id: productId, variant_id: variantId, qty };
        const result = await client.mutate({ mutation: ADD_TO_CART, variables });
        if (result.data) replaceCart(result.data.storeAddToCart);
        // A card add stays in place and its own notice is a live region: saying
        // it here too would read the same add out twice.
        if (options?.openDrawer !== false || isEmpty) showAdded();
        return true;
      } catch (error) {
        notifyError(parseApiError(error, t('ecommStore.cart.updateFailed')));
        return false;
      }
    },
    [client, cartToken, isEmpty, replaceCart, showAdded, t],
  );

  const addCombo = useCallback(
    async (comboId: string) => {
      try {
        const result = await client.mutate({ mutation: ADD_COMBO, variables: { cart_token: cartToken, combo_id: comboId } });
        if (result.data) replaceCart(result.data.storeAddComboToCart);
        showAdded();
        return true;
      } catch (error) {
        notifyError(parseApiError(error, t('ecommStore.cart.updateFailed')));
        return false;
      }
    },
    [client, cartToken, replaceCart, showAdded, t],
  );

  const removeCombo = useCallback(
    async (comboId: string) => {
      try {
        const result = await client.mutate({ mutation: REMOVE_COMBO, variables: { cart_token: cartToken, combo_id: comboId } });
        if (result.data) replaceCart(result.data.storeRemoveComboFromCart);
        setAnnouncement(t('ecommStore.cart.removed'));
        return true;
      } catch (error) {
        notifyError(parseApiError(error, t('ecommStore.cart.updateFailed')));
        return false;
      }
    },
    [client, cartToken, replaceCart, t],
  );

  const setQty = useCallback(
    async (productId: string, variantId: string, qty: number) => {
      try {
        const variables = { cart_token: cartToken, product_id: productId, variant_id: variantId, qty };
        const result = await client.mutate({ mutation: SET_CART_QTY, variables });
        if (result.data) replaceCart(result.data.storeSetCartQty);
        setAnnouncement(qty > 0 ? t('ecommStore.cart.updated') : t('ecommStore.cart.removed'));
        return true;
      } catch (error) {
        notifyError(parseApiError(error, t('ecommStore.cart.updateFailed')));
        return false;
      }
    },
    [client, cartToken, replaceCart, t],
  );

  const applyCoupon = useCallback(
    async (code: string) => {
      try {
        const result = await client.mutate({ mutation: APPLY_COUPON, variables: { cart_token: cartToken, code } });
        if (result.data) replaceCart(result.data.storeApplyCoupon);
        setAnnouncement(code ? t('ecommStore.cart.couponApplied') : t('ecommStore.cart.couponRemoved'));
        return null;
      } catch (error) {
        return parseApiError(error, t('ecommStore.cart.updateFailed'));
      }
    },
    [client, cartToken, replaceCart, t],
  );

  const value = useMemo<CartValue>(
    () => ({
      cart: data?.storeCart ?? null,
      loading,
      cartToken,
      addToCart,
      addCombo,
      removeCombo,
      setQty,
      applyCoupon,
      replaceCart,
      drawerOpen: drawer.open,
      justAdded: drawer.added,
      setDrawerOpen,
      announcement,
    }),
    [data, loading, cartToken, addToCart, addCombo, removeCombo, setQty, applyCoupon, replaceCart, drawer, setDrawerOpen, announcement],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart needs a CartProvider');
  return value;
}
