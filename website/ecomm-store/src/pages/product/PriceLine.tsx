import { Box, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';

import { Mrp, PriceDrop } from '../../components/PriceNotes';
import type { StoreProduct } from '../../graphql/product';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** What carries a price: the product, or the option chosen from it. */
type Priced = Pick<StoreProduct, 'price' | 'mrp' | 'discount_pct' | 'lowest_price_30d' | 'sale_ends_at'>;

/** The chosen option's price, set large, with its MRP, what it is down from and when a sale price ends. */
export function PriceLine({ priced }: Readonly<{ priced: Priced }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { formatDateTime } = useDateFormat();
  return (
    <Box aria-live="polite">
      <Stack direction="row" useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap', gap: '12px' }}>
        <Typography sx={{ fontWeight: 600, fontSize: { xs: '2.25rem', md: '2.5rem' }, lineHeight: 1 }}>{money(priced.price)}</Typography>
        <Mrp price={priced.price} mrp={priced.mrp} />
      </Stack>
      <PriceDrop pct={priced.discount_pct} lowest={priced.lowest_price_30d} />
      {priced.sale_ends_at ? <Typography sx={{ color: T.muted }}>{t('ecommStore.price.saleEnds', { vars: { date: formatDateTime(priced.sale_ends_at) } })}</Typography> : null}
    </Box>
  );
}
