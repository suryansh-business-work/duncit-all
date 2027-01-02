import { Box, Stack, Typography } from '@mui/material';

import type { StoreProductCard } from '../../graphql/catalog';
import { visuallyHidden } from '../../lib/a11y';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

const TAG_SX = { fontSize: '0.75rem', fontWeight: 700 } as const;

/** "Bestseller" when units sold say so, else that few are left. */
const badgeKey = (product: StoreProductCard): string => {
  if (product.is_bestseller) return 'ecommStore.card.bestseller';
  return product.low_stock && product.in_stock ? 'ecommStore.card.lowStock' : '';
};

/**
 * The words in a card photo's corner: what the price is down by (only from a
 * known lower price of the last 30 days, never from the MRP), then its one tag.
 * A screen reader hears what it is down from; the product's page prints it.
 */
export function CardTags({ product }: Readonly<{ product: StoreProductCard }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const badge = badgeKey(product);
  const { discount_pct: pct, lowest_price_30d: lowest } = product;
  const off = pct > 0 && lowest !== null;
  if (!off && !badge) return null;
  return (
    <Stack sx={{ position: 'absolute', left: 10, top: 12, maxWidth: 'calc(100% - 64px)', pointerEvents: 'none', color: T.ctaInk }}>
      {off ? (
        <Typography sx={TAG_SX}>
          <span aria-hidden>{t('ecommStore.card.off', { vars: { pct } })}</span>
          <Box component="span" sx={visuallyHidden}>
            {t('ecommStore.price.offLowest', { vars: { pct, price: money(lowest) } })}
          </Box>
        </Typography>
      ) : null}
      {badge ? <Typography sx={TAG_SX}>{t(badge)}</Typography> : null}
    </Stack>
  );
}
