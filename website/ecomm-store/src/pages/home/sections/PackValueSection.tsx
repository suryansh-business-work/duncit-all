import { Link as RouterLink } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useMoney } from '../../../lib/money';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { packRates, type PackRate } from './packValue';
import type { SectionProps } from './types';

const CARD_SX = {
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '360px minmax(0, 1fr)' },
  gap: '24px',
  alignItems: 'center',
  bgcolor: T.surface,
  border: 1,
  borderColor: T.border,
  borderRadius: `${T.radius.banner}px`,
  p: { xs: '20px', md: '48px' },
} as const;

const SOFT_BUTTON_SX = { minHeight: 48, px: '24px', bgcolor: T.soft, color: T.ctaInk, '&:hover, &:active': { bgcolor: T.softBar } } as const;

/** One pack: its size, a bar as long as its price a kilo, and that price. */
function RateRow({ rate }: Readonly<{ rate: PackRate }>) {
  const { t } = useStoreT();
  const money = useMoney();
  return (
    <Stack component="li" direction="row" sx={{ alignItems: 'center', gap: '12px', minWidth: 0 }}>
      <Typography sx={{ width: 48, flexShrink: 0, fontWeight: 700, fontSize: '0.875rem' }}>{rate.label}</Typography>
      <Box aria-hidden sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ width: `${rate.width}%`, height: { xs: 28, md: 36 }, borderRadius: `${T.radius.pill}px`, bgcolor: rate.good ? T.cta : T.softBar }} />
      </Box>
      <Typography sx={{ width: 76, flexShrink: 0, textAlign: 'right', fontWeight: 700 }}>{t('ecommStore.home.perKg', { vars: { price: money(rate.perKg) } })}</Typography>
    </Stack>
  );
}

/** PACK_VALUE, "Bigger bag, smaller bill": what a kilo costs in each pack of one product, worked out from its live prices. */
export function PackValueSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const product = section.products[0];
  const rates = packRates(product?.options ?? []);
  if (!product || rates.length === 0) return null;
  const title = section.title || t('ecommStore.home.packValueTitle');
  const dear = rates.reduce((worst, rate) => (rate.perKg > worst.perKg ? rate : worst));
  const cheap = rates.reduce((best, rate) => (rate.perKg < best.perKg ? rate : best));
  const pct = Math.round(((dear.perKg - cheap.perKg) / dear.perKg) * 100);
  // A product's name up to its first divider: "Puppy food · Chicken" reads as "Puppy food".
  const [name] = product.title.split(' · ');
  return (
    <Box component="section" aria-label={title} sx={CARD_SX}>
      <Stack sx={{ alignItems: 'flex-start', gap: '12px', minWidth: 0 }}>
        <Typography variant="h2" sx={{ fontSize: { xs: '1.5rem', md: '2.25rem' }, textWrap: 'wrap' }}>
          {title}
        </Typography>
        {pct > 0 ? <Typography sx={{ color: T.subtle, fontSize: '0.875rem' }}>{t('ecommStore.home.packValueLine', { vars: { name, pct, cheap: cheap.label, dear: dear.label } })}</Typography> : null}
        <DuncitButton component={RouterLink} to={paths.product(product.slug)} variant="text" sx={SOFT_BUTTON_SX}>
          {t('ecommStore.home.choosePack')}
        </DuncitButton>
      </Stack>
      <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0, gap: '12px', minWidth: 0 }}>
        {rates.map((rate) => (
          <RateRow key={rate.id} rate={rate} />
        ))}
      </Stack>
    </Box>
  );
}
