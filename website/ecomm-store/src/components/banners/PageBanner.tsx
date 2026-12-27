import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';

import type { StoreBanner } from '../../graphql/banners';
import { useItemPicture } from '../../lib/itemPicture';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { CtaPill } from '../../pages/home/sections/CtaPill';
import { CircleButton } from '../CircleButton';
import { SmartLink } from '../SmartLink';
import { BANNER_LOOK } from './look';

/** The picture in its own shape at every width, so none of it is ever cut off. */
function BannerPicture({ banner }: Readonly<{ banner: StoreBanner }>) {
  const { wide, phone } = useItemPicture(banner);
  return (
    <Box component="picture" sx={{ display: 'block', '& img': { display: 'block', width: '100%', height: 'auto' } }}>
      <source media="(max-width: 899.95px)" srcSet={phone} />
      <img src={wide} alt={banner.image_alt} loading="lazy" decoding="async" />
    </Box>
  );
}

function PlainBanner({ banner }: Readonly<{ banner: StoreBanner }>) {
  const dark = banner.theme === 'INK' || banner.theme === 'RED';
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} sx={{ alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between', gap: '20px', px: { xs: '20px', md: '40px' }, py: { xs: '28px', md: '36px' }, pr: { xs: '64px', md: '84px' } }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h2" sx={{ color: 'inherit', fontSize: { xs: '1.75rem', md: '2.125rem' } }}>
          {banner.heading}
        </Typography>
        {banner.body ? <Typography sx={{ color: 'inherit', mt: '8px', maxWidth: '44em' }}>{banner.body}</Typography> : null}
      </Box>
      {banner.link ? <CtaPill label={banner.link_label} link={banner.link} inverse={dark} sx={{ flexShrink: 0 }} /> : null}
    </Stack>
  );
}

/** A banner on a page: a heading, text and button on a flat fill, or a picture. */
export function PageBanner({ banner, onClose }: Readonly<{ banner: StoreBanner; onClose: () => void }>) {
  const { t } = useStoreT();
  const image = banner.style === 'IMAGE';
  const name = image ? banner.image_alt : banner.heading;
  let content: ReactNode = <PlainBanner banner={banner} />;
  if (image) {
    const picture = <BannerPicture banner={banner} />;
    content = banner.link ? <SmartLink to={banner.link} sx={{ display: 'block' }}>{picture}</SmartLink> : picture;
  }
  return (
    <Box component="aside" aria-label={name} data-testid="store-page-banner" sx={{ ...(image ? {} : BANNER_LOOK[banner.theme]), position: 'relative', borderRadius: `${T.radius.card}px`, overflow: 'hidden' }}>
      {content}
      {banner.dismissible ? (
        <CircleButton aria-label={t('ecommStore.banners.close', { vars: { name } })} onClick={onClose} sx={{ position: 'absolute', top: 12, right: 12, width: 44, height: 44, bgcolor: T.surface, color: T.ink }}>
          <CloseRoundedIcon />
        </CircleButton>
      ) : null}
    </Box>
  );
}
