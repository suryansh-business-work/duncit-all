import { Box, Stack, Typography } from '@mui/material';

import { useItemPicture } from '../../../../lib/itemPicture';
import { useStoreT } from '../../../../i18n';
import { STORE_TOKENS as T } from '../../../../theme/tokens';
import { CtaPill } from '../CtaPill';
import type { SectionProps } from '../types';
import { VideoPlayer } from './VideoPlayer';

type Item = SectionProps['section']['items'][number];

function Film({ item }: Readonly<{ item: Item }>) {
  const { t } = useStoreT();
  const { wide } = useItemPicture(item);
  return (
    <Box
      component="section"
      aria-label={item.title || t('ecommStore.video.title')}
      sx={{ display: 'grid', alignItems: 'center', gap: { xs: '28px', md: '64px' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 7fr) minmax(0, 5fr)' } }}
    >
      <VideoPlayer src={item.video_url} poster={wide} title={item.title || t('ecommStore.video.title')} />
      <Stack sx={{ gap: '20px', alignItems: 'flex-start' }}>
        {item.eyebrow ? <Typography sx={{ color: T.ctaInk, fontWeight: 600 }}>{item.eyebrow}</Typography> : null}
        {item.title ? <Typography variant="h2">{item.title}</Typography> : null}
        {item.subtitle ? <Typography sx={{ color: T.muted, fontSize: { md: '1.125rem' }, maxWidth: '32em' }}>{item.subtitle}</Typography> : null}
        {item.link ? <CtaPill label={item.cta_label || t('ecommStore.home.shopNow')} link={item.link} /> : null}
      </Stack>
    </Box>
  );
}

/** VIDEO: a film beside its words. */
export function VideoSection({ section }: Readonly<SectionProps>) {
  const item = section.items[0];
  return item?.video_url ? <Film item={item} /> : null;
}
