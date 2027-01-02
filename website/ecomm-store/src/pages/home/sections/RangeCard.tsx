import { Box, Stack, Typography } from '@mui/material';

import { StoreImage } from '../../../components/StoreImage';
import type { StoreSectionItem } from '../../../graphql/catalog';
import { useItemPicture } from '../../../lib/itemPicture';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { CtaPill, PHONE_WIDE_SX } from './CtaPill';

/** One big range card: words and a pill on sand beside the picture; on a phone the picture on top, all of it full width. */
export function RangeCard({ item }: Readonly<{ item: StoreSectionItem }>) {
  const { t } = useStoreT();
  const { wide } = useItemPicture(item);
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' },
        gridTemplateRows: { xs: 'auto 1fr', md: 'none' },
        minHeight: { md: 300 },
        height: '100%',
        borderRadius: `${T.radius.card}px`,
        overflow: 'hidden',
        bgcolor: T.brandTint,
      }}
    >
      <Stack spacing={1.5} sx={{ p: { xs: '20px', md: '40px' }, justifyContent: 'center', minWidth: 0 }}>
        {item.eyebrow ? (
          <Typography variant="overline" component="p" sx={{ color: T.muted, lineHeight: 1.4 }}>
            {item.eyebrow}
          </Typography>
        ) : null}
        <Typography variant="h2" component="h3">
          {item.title}
        </Typography>
        {item.subtitle ? <Typography color="text.secondary">{item.subtitle}</Typography> : null}
        {item.link ? (
          <Box sx={{ pt: 0.5 }}>
            <CtaPill label={item.cta_label || t('ecommStore.home.shopNow')} link={item.link} sx={PHONE_WIDE_SX} />
          </Box>
        ) : null}
      </Stack>
      <Box sx={{ position: 'relative', minWidth: 0, order: { xs: -1, md: 0 }, aspectRatio: { xs: '16 / 10', md: 'auto' }, mt: { xs: '20px', md: 0 } }}>
        <StoreImage
          src={wide}
          alt=""
          width={480}
          height={520}
          sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', p: { xs: '0 20px', md: '32px' }, aspectRatio: 'auto' }}
        />
      </Box>
    </Box>
  );
}
