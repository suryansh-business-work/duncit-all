import { LinearProgress, Stack, Typography } from '@mui/material';

import type { StoreCart } from '../../graphql/cart';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { hasFreeDelivery } from './freeDelivery';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** How far the basket is from free delivery. Hidden when the store offers none. */
export function FreeShippingBar({ cart }: Readonly<{ cart: StoreCart }>) {
  const { t } = useStoreT();
  const money = useMoney();
  if (cart.free_shipping_above <= 0) return null;
  if (hasFreeDelivery(cart)) return <Typography sx={{ fontWeight: 500 }}>{t('ecommStore.cart.freeShippingReached')}</Typography>;
  const progress = Math.round((cart.items_total / cart.free_shipping_above) * 100);
  return (
    <Stack spacing={0.75}>
      <Typography sx={{ fontWeight: 500 }}>
        {t('ecommStore.cart.freeShippingRemaining', { vars: { amount: money(cart.amount_to_free_shipping) } })}
      </Typography>
      <LinearProgress
        variant="determinate"
        value={progress}
        color="primary"
        aria-label={t('ecommStore.cart.freeShippingProgress')}
        sx={{ height: 4, borderRadius: 4, bgcolor: T.surface }}
      />
    </Stack>
  );
}
