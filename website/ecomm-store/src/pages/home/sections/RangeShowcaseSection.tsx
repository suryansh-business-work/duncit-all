import { Box, Stack, Typography } from '@mui/material';

import { SectionHeading } from '../../../components/SectionHeading';
import { StoreImage } from '../../../components/StoreImage';
import type { StoreSectionItem } from '../../../graphql/catalog';
import { useItemPicture } from '../../../lib/itemPicture';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { CtaPill, PHONE_WIDE_SX } from './CtaPill';
import type { SectionProps } from './types';

/** One big range card: words and a pill on sand beside the picture; on a phone the picture on top, all of it full width. */
function RangeCard({ item }: Readonly<{ item: StoreSectionItem }>) {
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

/** RANGE_SHOWCASE, "Explore Our Range": two big cards side by side, stacked on a phone. */
export function RangeShowcaseSection({ section }: Readonly<SectionProps>) {
  if (section.items.length === 0) return null;
  return (
    <Box component="section" aria-label={section.title || undefined}>
      {section.title ? <SectionHeading title={section.title} subtitle={section.subtitle} /> : null}
      <Box
        component="ul"
        sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: { xs: 2, md: 3 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}
      >
        {section.items.map((item) => (
          <Box component="li" key={item.id}>
            <RangeCard item={item} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
