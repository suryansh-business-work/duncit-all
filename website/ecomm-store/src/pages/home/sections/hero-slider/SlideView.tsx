import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';

import { StoreImage } from '../../../../components/StoreImage';
import type { StoreSectionItem } from '../../../../graphql/catalog';
import { CONTENT_SX } from '../../../../theme/layout';
import { STORE_PALETTES, STORE_TOKENS as T, storeCssVars } from '../../../../theme/tokens';
import { CtaPill } from '../CtaPill';

/** Every slide is the same height, so the page under it never moves. */
const SLIDE_HEIGHT = { xs: 580, md: 600 } as const;

const PICTURE_SX = { position: 'absolute', inset: 0, height: '100%', aspectRatio: 'auto', objectFit: 'cover' } as const;

/** The pictures are light, so the words on them keep their dark ink when the store itself goes dark. */
const LIGHT_INKS = storeCssVars(STORE_PALETTES.light);

/** A slide without a phone picture keeps its wide one under the words instead of behind them. */
const LOWER_HALF_SX = { ...PICTURE_SX, top: 'auto', bottom: 0, height: '50%' } as const;

/**
 * One hero slide: the picture fills the band edge to edge and the words sit over
 * its calm left side (its top, on a phone), as real text. The page's one h1
 * lives elsewhere, so a slide's title is an h2 at display size.
 */
export function SlideView({ item, eager }: Readonly<{ item: StoreSectionItem; eager: boolean }>) {
  const { palette } = useTheme();
  const inks = palette.mode === 'dark' && item.image_url ? LIGHT_INKS : {};
  return (
    <Box sx={{ ...inks, position: 'relative', height: SLIDE_HEIGHT, overflow: 'hidden' }}>
      <Box sx={{ display: { xs: 'none', md: 'block' } }}>
        <StoreImage src={item.image_url} alt="" width={1440} height={600} eager={eager} sx={{ ...PICTURE_SX, objectPosition: '100% 50%' }} />
      </Box>
      <Box sx={{ display: { md: 'none' } }}>
        <StoreImage
          src={item.mobile_image_url || item.image_url}
          alt=""
          width={390}
          height={580}
          eager={eager}
          sx={item.mobile_image_url ? { ...PICTURE_SX, objectPosition: '50% 100%' } : LOWER_HALF_SX}
        />
      </Box>
      <Box
        sx={{
          ...CONTENT_SX,
          position: 'relative',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: { xs: 'flex-start', md: 'center' },
          pt: { xs: '36px', md: 0 },
          pb: { xs: 0, md: '40px' },
          color: T.ink,
        }}
      >
        {item.eyebrow ? <Typography sx={{ color: T.muted, fontWeight: 600, mb: '12px' }}>{item.eyebrow}</Typography> : null}
        {item.title ? (
          <Typography variant="h1" component="h2" sx={{ fontSize: { xs: '2.625rem', md: '3.5rem' }, lineHeight: 0.98, maxWidth: { xs: 350, md: 390 } }}>
            {item.title}
          </Typography>
        ) : null}
        {item.subtitle ? (
          <Typography sx={{ fontSize: { xs: '1.1875rem', md: '1.5rem' }, lineHeight: 1.3, fontWeight: { xs: 600, md: 500 }, textWrap: 'balance', maxWidth: { xs: 310, md: 350 }, mt: { xs: '12px', md: '20px' } }}>
            {item.subtitle}
          </Typography>
        ) : null}
        {item.cta_label && item.link ? <CtaPill label={item.cta_label} link={item.link} sx={{ mt: { xs: '20px', md: '32px' } }} /> : null}
      </Box>
    </Box>
  );
}
