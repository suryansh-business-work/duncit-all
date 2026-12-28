import { Typography } from '@mui/material';

import { useMoney } from '../lib/money';
import { useStoreT } from '../i18n';
import { STORE_TOKENS as T } from '../theme/tokens';

/** The printed maximum retail price, named as such: it is not what the product used to sell for. */
export function Mrp({ price, mrp }: Readonly<{ price: number; mrp: number }>) {
  const { t } = useStoreT();
  const money = useMoney();
  if (mrp <= price) return null;
  return <Typography sx={{ fontSize: '0.9375rem', color: T.subtle }}>{t('ecommStore.price.mrp', { vars: { price: money(mrp) } })}</Typography>;
}

/** What the price is down from: the lowest one of the 30 days before. Nothing when no such price is known. */
export function PriceDrop({ pct, lowest }: Readonly<{ pct: number; lowest: number | null }>) {
  const { t } = useStoreT();
  const money = useMoney();
  if (pct <= 0 || lowest === null) return null;
  return <Typography sx={{ fontWeight: 600, fontSize: '0.875rem', color: T.ctaInk }}>{t('ecommStore.price.offLowest', { vars: { pct, price: money(lowest) } })}</Typography>;
}
