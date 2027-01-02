import { Box, Typography } from '@mui/material';

import { useMoney } from '../lib/money';
import { visuallyHidden } from '../lib/a11y';
import { useStoreT } from '../i18n';
import { STORE_TOKENS as T } from '../theme/tokens';

/**
 * The printed maximum retail price, named as such: it is not what the product
 * used to sell for. A card (`small`) shows the struck figure alone and leaves
 * the name to a screen reader.
 */
export function Mrp({ price, mrp, small = false }: Readonly<{ price: number; mrp: number; small?: boolean }>) {
  const { t } = useStoreT();
  const money = useMoney();
  if (mrp <= price) return null;
  const named = t('ecommStore.price.mrp', { vars: { price: money(mrp) } });
  if (!small) return <Typography sx={{ fontSize: '0.9375rem', color: T.subtle }}>{named}</Typography>;
  return (
    <Typography sx={{ fontSize: '0.75rem', color: T.subtle }}>
      <Box component="span" aria-hidden sx={{ textDecoration: 'line-through' }}>
        {money(mrp)}
      </Box>
      <Box component="span" sx={visuallyHidden}>
        {named}
      </Box>
    </Typography>
  );
}

/** What the price is down from: the lowest one of the 30 days before. Nothing when no such price is known. */
export function PriceDrop({ pct, lowest }: Readonly<{ pct: number; lowest: number | null }>) {
  const { t } = useStoreT();
  const money = useMoney();
  if (pct <= 0 || lowest === null) return null;
  return <Typography sx={{ fontWeight: 600, fontSize: '0.875rem', color: T.ctaInk }}>{t('ecommStore.price.offLowest', { vars: { pct, price: money(lowest) } })}</Typography>;
}
