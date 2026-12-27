import { Box, Stack, Typography } from '@mui/material';

import { SmartLink } from '../../../../components/SmartLink';
import { StoreImage } from '../../../../components/StoreImage';
import type { StoreProductCard, StoreSectionItem } from '../../../../graphql/catalog';
import { useStoreT } from '../../../../i18n';
import { useItemPicture } from '../../../../lib/itemPicture';
import { useMoney } from '../../../../lib/money';
import { CONTENT_SX } from '../../../../theme/layout';
import { STORE_PALETTES, STORE_TOKENS as T, storeCssVars } from '../../../../theme/tokens';
import { CtaPill } from '../CtaPill';

/** Every slide is the same height, so the page under it never moves, and short enough that the next section shows. */
const FRAME_SX = {
  ...CONTENT_SX,
  height: { xs: 560, sm: 440, md: 500 },
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(0, 1fr)', md: 'minmax(0, 5fr) minmax(0, 7fr)' },
  gridTemplateRows: { xs: 'auto minmax(0, 1fr)', sm: 'minmax(0, 1fr)' },
  columnGap: { sm: '24px', md: '40px' },
  rowGap: '20px',
  color: T.ink,
} as const;

/** The whole picture, standing on the band's floor: another shape leaves room beside it, never a cut edge. */
const PICTURE_SX = { height: '100%', aspectRatio: 'auto', objectFit: 'contain', objectPosition: '50% 100%' } as const;

/** A picture made for the light look only keeps light surroundings and dark words when the store goes dark. */
const LIGHT_SURROUNDINGS = { ...storeCssVars(STORE_PALETTES.light), background: STORE_PALETTES.light.heroFrom };

interface SlideViewProps {
  item: StoreSectionItem;
  /** The product this slide opens, when it opens one. */
  product?: StoreProductCard;
  eager: boolean;
}

/** What the slide's product costs today, beside the button that opens it. */
function SlidePrice({ product }: Readonly<{ product: StoreProductCard }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const price = money(product.price);
  return (
    <Box>
      <Typography sx={{ fontWeight: 600, fontSize: '1.375rem', lineHeight: 1.2 }}>{product.has_variants ? t('ecommStore.price.from', { vars: { price } }) : price}</Typography>
      {product.mrp > product.price ? <Typography sx={{ color: T.muted, fontSize: '0.9375rem' }}>{t('ecommStore.price.mrp', { vars: { price: money(product.mrp) } })}</Typography> : null}
    </Box>
  );
}

/**
 * One hero slide: the words, as real text, and the picture beside them (under
 * them, on a phone), so neither ever covers the other. The page's one h1 lives
 * elsewhere, so a slide's title is an h2 at display size. The picture opens
 * what the button opens; the button is the one a keyboard and a screen reader get.
 */
export function SlideView({ item, product, eager }: Readonly<SlideViewProps>) {
  const { wide, phone, lightOnly } = useItemPicture(item);
  const pictures = (
    <>
      <StoreImage src={wide} alt="" width={720} height={500} eager={eager} sx={{ ...PICTURE_SX, display: { xs: 'none', sm: 'block' } }} />
      <StoreImage src={phone} alt="" width={390} height={300} eager={eager} sx={{ ...PICTURE_SX, display: { sm: 'none' } }} />
    </>
  );
  return (
    <Box sx={lightOnly ? LIGHT_SURROUNDINGS : {}}>
      <Box sx={FRAME_SX}>
        <Box sx={{ alignSelf: { xs: 'start', sm: 'center' }, pt: { xs: '28px', sm: 0 }, minWidth: 0 }}>
          {item.title ? (
            <Typography variant="h1" component="h2" sx={{ fontSize: { xs: '2.375rem', md: '3.75rem' }, lineHeight: 1.04, maxWidth: '9em', textWrap: 'balance' }}>
              {item.title}
            </Typography>
          ) : null}
          {item.subtitle ? (
            <Typography sx={{ color: T.muted, fontSize: { xs: '1.0625rem', md: '1.25rem' }, lineHeight: 1.45, maxWidth: '24em', mt: { xs: '10px', md: '18px' } }}>{item.subtitle}</Typography>
          ) : null}
          <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: '20px', rowGap: '12px', mt: { xs: '18px', md: '28px' } }}>
            {item.cta_label && item.link ? <CtaPill label={item.cta_label} link={item.link} /> : null}
            {product ? <SlidePrice product={product} /> : null}
          </Stack>
        </Box>
        <Box sx={{ minHeight: 0, pt: { sm: '24px' } }}>
          {item.link ? (
            <SmartLink to={item.link} tabIndex={-1} aria-hidden draggable={false} sx={{ display: 'block', height: '100%', '& img': { WebkitUserDrag: 'none' } }}>
              {pictures}
            </SmartLink>
          ) : (
            pictures
          )}
        </Box>
      </Box>
    </Box>
  );
}
