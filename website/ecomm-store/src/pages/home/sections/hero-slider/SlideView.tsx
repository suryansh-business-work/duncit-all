import { Box, Typography } from '@mui/material';
import { imageSourceUrl } from '@duncit/utils';

import { SmartLink } from '../../../../components/SmartLink';
import { StoreImage } from '../../../../components/StoreImage';
import type { StoreProductCard, StoreSectionItem } from '../../../../graphql/catalog';
import { useStoreT } from '../../../../i18n';
import { useItemPicture } from '../../../../lib/itemPicture';
import { useMoney } from '../../../../lib/money';
import { STORE_PALETTES, STORE_TOKENS as T, storeCssVars } from '../../../../theme/tokens';
import { CtaPill, PHONE_WIDE_SX } from '../CtaPill';

/** Words beside the picture on a wide screen, over it on a phone, so neither ever covers the other. */
const FRAME_SX = {
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 11fr) minmax(0, 13fr)', lg: '520px minmax(0, 1fr)' },
  alignItems: 'end',
  gap: '16px',
  height: '100%',
  pl: { xs: '16px', md: '56px' },
  pr: { xs: '16px', md: 0 },
  pt: { xs: '24px', md: 0 },
  color: T.ink,
  background: T.heroGradient,
} as const;

/** The light red disc the pet stands in front of; the band clips its lower half. */
const DISC_SX = {
  position: 'absolute',
  left: '50%',
  transform: 'translateX(-50%)',
  bottom: { xs: -60, md: -110 },
  width: { xs: 300, md: 560 },
  height: { xs: 300, md: 560 },
  borderRadius: '50%',
  bgcolor: T.soft,
} as const;

/** The whole picture, standing on the band's floor: another shape leaves room beside it, never a cut edge. */
const PICTURE_SX = { position: 'absolute', inset: 0, height: '100%', aspectRatio: 'auto', objectFit: 'contain', objectPosition: '50% 100%' } as const;

/** A picture made for the light look only keeps light surroundings and dark words when the store goes dark. */
const LIGHT_SURROUNDINGS = { ...storeCssVars(STORE_PALETTES.light), height: '100%' };

/** Below this width a slide shows its phone picture. */
const PHONE_MEDIA = '(max-width: 599.95px)';

interface SlideViewProps {
  item: StoreSectionItem;
  /** The product this slide opens, when it opens one. */
  product?: StoreProductCard;
  eager: boolean;
}

/** The button's words, with what the slide's product costs today. */
function useCtaLabel(label: string, product: StoreProductCard | undefined): string {
  const { t } = useStoreT();
  const money = useMoney();
  if (!product) return label;
  const key = product.has_variants ? 'ecommStore.hero.ctaFrom' : 'ecommStore.hero.ctaPrice';
  return t(key, { vars: { label, price: money(product.price) } });
}

/**
 * One hero slide: the words, as real text, and the picture. The page's one h1
 * lives elsewhere, so a slide's title is an h2 at display size. The picture
 * opens what the button opens; the button is the one a keyboard and a screen
 * reader get.
 */
export function SlideView({ item, product, eager }: Readonly<SlideViewProps>) {
  const { wide, phone, lightOnly } = useItemPicture(item);
  const { t } = useStoreT();
  // A slide selling a product always has a button to carry its price.
  const words = item.cta_label || (product ? t('ecommStore.home.shopNow') : '');
  const label = useCtaLabel(words, product);
  const picture = (
    <Box component="picture">
      {phone === wide ? null : <source media={PHONE_MEDIA} srcSet={imageSourceUrl(phone, 780)} />}
      <StoreImage src={wide} alt="" width={720} height={524} eager={eager} sx={PICTURE_SX} />
    </Box>
  );
  return (
    <Box sx={lightOnly ? LIGHT_SURROUNDINGS : { height: '100%' }}>
      <Box sx={FRAME_SX}>
        <Box sx={{ alignSelf: 'center', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: { xs: '16px', md: '24px' }, py: { md: '56px' } }}>
          {item.eyebrow ? <Typography sx={{ color: T.ctaInk, fontSize: '0.875rem', lineHeight: 1.2, fontWeight: 700 }}>{item.eyebrow}</Typography> : null}
          {item.title ? (
            <Typography variant="h1" component="h2" sx={{ fontSize: { xs: '2.5rem', md: '3.75rem', lg: '4.75rem' }, lineHeight: 1.02, textWrap: 'balance' }}>
              {item.title}
            </Typography>
          ) : null}
          {item.subtitle ? <Typography sx={{ color: T.subtle, fontSize: { xs: '0.9375rem', md: '1.125rem' }, lineHeight: 1.5, maxWidth: 420 }}>{item.subtitle}</Typography> : null}
          {words && item.link ? <CtaPill label={label} link={item.link} sx={PHONE_WIDE_SX} /> : null}
        </Box>
        <Box sx={{ position: 'relative', height: { xs: 230, md: 440 }, minWidth: 0 }}>
          <Box aria-hidden sx={DISC_SX} />
          {item.link ? (
            <SmartLink to={item.link} tabIndex={-1} aria-hidden draggable={false} sx={{ display: 'block', position: 'absolute', inset: 0, '& img': { WebkitUserDrag: 'none' } }}>
              {picture}
            </SmartLink>
          ) : (
            picture
          )}
        </Box>
      </Box>
    </Box>
  );
}
