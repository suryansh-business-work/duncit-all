import { Stack, Typography } from '@mui/material';

import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** The chosen option's price, set large, with the struck list price and what it saves. */
export function PriceLine({ price, mrp, discountPct }: Readonly<{ price: number; mrp: number; discountPct: number }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const reduced = mrp > price;
  return (
    <Stack direction="row" useFlexGap aria-live="polite" sx={{ alignItems: 'baseline', flexWrap: 'wrap', gap: '12px' }}>
      <Typography sx={{ fontWeight: 600, fontSize: '2.25rem', lineHeight: 1 }}>{money(price)}</Typography>
      {reduced ? (
        <Typography component="s" sx={{ color: T.subtle }} aria-label={t('ecommStore.price.wasNamed', { vars: { price: money(mrp) } })}>
          {money(mrp)}
        </Typography>
      ) : null}
      {reduced && discountPct > 0 ? <Typography sx={{ color: T.ctaInk, fontWeight: 600 }}>{t('ecommStore.price.off', { vars: { pct: discountPct } })}</Typography> : null}
    </Stack>
  );
}
