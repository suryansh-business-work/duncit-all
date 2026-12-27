import { useState } from 'react';
import { CartQuantityControl } from '@duncit/ui';

import { useCart } from '../../app/providers/CartProvider';
import { setUnits, type CartSetRow } from '../../components/cart/cartSets';
import { useCartControlLabels } from '../../components/cart/useCartControlLabels';
import { OrderedItem } from '../../components/OrderedItem';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

const CONTROL_SX = { mt: '6px', width: 116, height: 44, justifyContent: 'space-between', bgcolor: T.surface, border: 1, borderColor: T.inputBorder, borderRadius: T.radius.pill } as const;

/** One product of the order, with its quantity still open: more of it, or fewer down to one (or to the set's own units). */
export function CheckoutItem({ line, own, elsewhere }: Readonly<CartSetRow>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { setQty } = useCart();
  const [busy, setBusy] = useState(false);
  const name = line.name || t('ecommStore.cart.unnamed');
  const labels = useCartControlLabels(name);
  const change = async (next: number) => {
    setBusy(true);
    await setQty(line.product_id, line.variant_id, next + elsewhere);
    setBusy(false);
  };
  const units = own > 0 ? setUnits(t, own, line.quantity) : t('ecommStore.order.qty', { vars: { qty: line.quantity } });
  return (
    <OrderedItem name={name} detail={[line.variant_label, units].filter(Boolean).join(', ')} image={line.image_url} total={money(line.line_total)}>
      {line.quantity > 0 ? <CartQuantityControl quantity={line.quantity} min={Math.max(1, own)} max={line.max_qty - elsewhere} labels={labels} onChange={change} busy={busy} testIdPrefix="checkout-line" sx={CONTROL_SX} /> : null}
    </OrderedItem>
  );
}
