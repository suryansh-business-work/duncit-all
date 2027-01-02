import { Box, Typography } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** What comes on top of the price, before anything is in the cart: delivery, how to pay and the Cash on Delivery fee. */
export function DeliveryCosts({ codAvailable }: Readonly<{ codAvailable: boolean }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { flat_shipping_fee: fee, free_shipping_above: freeAbove, cod_enabled: codEnabled, cod_fee: codFee } = useStoreSettings();
  const lines = [
    fee > 0 ? t('ecommStore.delivery.about', { vars: { fee: money(fee) } }) : t('ecommStore.delivery.byPincode'),
    freeAbove > 0 ? t('ecommStore.delivery.freeAbove', { vars: { amount: money(freeAbove) } }) : '',
    t(codEnabled && codAvailable ? 'ecommStore.delivery.payOnlineOrCod' : 'ecommStore.delivery.payOnline'),
    codEnabled && codAvailable && codFee > 0 ? t('ecommStore.delivery.codFee', { vars: { fee: money(codFee) } }) : '',
  ].filter(Boolean);
  return (
    <Box data-testid="product-delivery-costs">
      {lines.map((line) => (
        <Typography key={line} sx={{ color: T.muted }}>
          {line}
        </Typography>
      ))}
    </Box>
  );
}
