import { Box, Typography } from '@mui/material';

import { StoreImage } from '../../../../components/StoreImage';
import type { StoreSectionItem } from '../../../../graphql/catalog';
import { useItemPicture } from '../../../../lib/itemPicture';
import { CONTENT_SX } from '../../../../theme/layout';
import { STORE_PALETTES, STORE_TOKENS as T, storeCssVars } from '../../../../theme/tokens';
import { CtaPill } from '../CtaPill';

/** Every slide is the same height, so the page under it never moves. A phone's bottom strip is left to the controls. */
const FRAME_SX = {
  ...CONTENT_SX,
  height: { xs: 620, sm: 560, md: 600 },
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(0, 1fr)', md: 'minmax(0, 5fr) minmax(0, 6fr)' },
  gridTemplateRows: { xs: 'auto minmax(0, 1fr)', sm: 'minmax(0, 1fr)' },
  columnGap: { sm: '24px', md: '48px' },
  rowGap: '20px',
  pb: { xs: '92px', sm: 0 },
  color: T.ink,
} as const;

/** The whole picture, standing on the band's floor: another shape leaves room beside it, never a cut edge. */
const PICTURE_SX = { height: '100%', aspectRatio: 'auto', objectFit: 'contain', objectPosition: '50% 100%' } as const;

/** A picture made for the light look only keeps light surroundings and dark words when the store goes dark. */
const LIGHT_SURROUNDINGS = { ...storeCssVars(STORE_PALETTES.light), background: STORE_PALETTES.light.heroFrom };

/**
 * One hero slide: the words, as real text, and the picture beside them (under
 * them, on a phone), so neither ever covers the other. The page's one h1 lives
 * elsewhere, so a slide's title is an h2 at display size.
 */
export function SlideView({ item, eager }: Readonly<{ item: StoreSectionItem; eager: boolean }>) {
  const { wide, phone, lightOnly } = useItemPicture(item);
  return (
    <Box sx={lightOnly ? LIGHT_SURROUNDINGS : {}}>
      <Box sx={FRAME_SX}>
        <Box sx={{ alignSelf: { xs: 'start', sm: 'center' }, pt: { xs: '32px', sm: 0 }, pb: { sm: '72px' }, minWidth: 0 }}>
          {item.eyebrow ? <Typography sx={{ color: T.muted, fontWeight: 600, mb: '12px' }}>{item.eyebrow}</Typography> : null}
          {item.title ? (
            <Typography variant="h1" component="h2" sx={{ fontSize: { xs: '2.5rem', md: '4rem' }, lineHeight: 1, maxWidth: '9em' }}>
              {item.title}
            </Typography>
          ) : null}
          {item.subtitle ? (
            <Typography sx={{ color: T.muted, fontSize: { xs: '1.0625rem', md: '1.375rem' }, lineHeight: 1.4, maxWidth: '24em', mt: { xs: '12px', md: '20px' } }}>{item.subtitle}</Typography>
          ) : null}
          {item.cta_label && item.link ? <CtaPill label={item.cta_label} link={item.link} sx={{ mt: { xs: '18px', md: '32px' } }} /> : null}
        </Box>
        <Box sx={{ minHeight: 0, pt: { sm: '28px' }, display: { xs: 'none', sm: 'block' } }}>
          <StoreImage src={wide} alt="" width={720} height={600} eager={eager} sx={PICTURE_SX} />
        </Box>
        <Box sx={{ minHeight: 0, display: { sm: 'none' } }}>
          <StoreImage src={phone} alt="" width={390} height={300} eager={eager} sx={PICTURE_SX} />
        </Box>
      </Box>
    </Box>
  );
}
