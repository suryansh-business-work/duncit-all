import { useLocation } from 'react-router';
import { Stack } from '@mui/material';

import type { StoreBannerPosition } from '../../graphql/banners';
import { PageBanner } from './PageBanner';
import { Strip } from './Strip';
import { isOnPage, useBanners } from './useBanners';

/** The operator's strips, above the header of every page. */
export function StoreStrips() {
  const { banners, close } = useBanners((banner) => banner.kind === 'STRIP');
  return (
    <>
      {banners.map((strip) => (
        <Strip key={strip.id} strip={strip} onClose={() => close(strip.id)} />
      ))}
    </>
  );
}

/** The operator's banners for this page, at its top or its bottom. */
export function PageBanners({ position }: Readonly<{ position: StoreBannerPosition }>) {
  const { pathname } = useLocation();
  const { banners, close } = useBanners((banner) => banner.kind === 'PAGE' && banner.position === position && isOnPage(banner.pages, pathname));
  if (banners.length === 0) return null;
  const gap = { xs: '28px', md: '40px' };
  return (
    <Stack sx={{ gap: '16px', ...(position === 'TOP' ? { pt: pathname === '/' ? '20px' : 0, mb: gap } : { mt: gap }) }}>
      {banners.map((banner) => (
        <PageBanner key={banner.id} banner={banner} onClose={() => close(banner.id)} />
      ))}
    </Stack>
  );
}
