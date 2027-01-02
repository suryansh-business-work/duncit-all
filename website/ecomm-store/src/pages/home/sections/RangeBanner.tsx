import { Box, Stack, Typography } from '@mui/material';

import { StoreImage } from '../../../components/StoreImage';
import type { StoreSectionItem } from '../../../graphql/catalog';
import { useItemPicture } from '../../../lib/itemPicture';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { CtaPill } from './CtaPill';

const BANNER_SX = {
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 460px)' },
  columnGap: '16px',
  rowGap: '16px',
  borderRadius: `${T.radius.banner}px`,
  overflow: 'hidden',
  bgcolor: T.sunny,
  px: { xs: '20px', md: '56px' },
  pt: { xs: '24px', md: 0 },
} as const;

/** A single range card as one wide warm band: words, a button, and the pets standing on its floor. */
export function RangeBanner({ item }: Readonly<{ item: StoreSectionItem }>) {
  const { t } = useStoreT();
  const { wide } = useItemPicture(item);
  return (
    <Box sx={BANNER_SX}>
      <Stack sx={{ alignItems: 'flex-start', alignSelf: 'center', gap: '16px', minWidth: 0, pt: { xs: '24px', md: '48px' }, pb: { xs: 0, md: '48px' } }}>
        {item.eyebrow ? <Typography sx={{ color: T.ctaInk, fontSize: '0.875rem', fontWeight: 700 }}>{item.eyebrow}</Typography> : null}
        <Typography variant="h2" component="h3" sx={{ fontSize: { xs: '1.75rem', md: '2.75rem' }, textWrap: 'wrap' }}>
          {item.title}
        </Typography>
        {item.subtitle ? <Typography sx={{ color: T.subtle, fontSize: '0.9375rem' }}>{item.subtitle}</Typography> : null}
        {item.link ? <CtaPill label={item.cta_label || t('ecommStore.home.shopNow')} link={item.link} sx={{ minHeight: 48, height: 48, px: '24px' }} /> : null}
      </Stack>
      <StoreImage src={wide} alt="" width={460} height={340} sx={{ width: '100%', height: { xs: 230, md: 340 }, aspectRatio: 'auto', objectPosition: '50% 100%', alignSelf: 'end' }} />
    </Box>
  );
}
