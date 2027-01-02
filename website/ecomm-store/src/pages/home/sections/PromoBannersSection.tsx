import { Box, Stack, Typography } from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';

import { SectionHeading } from '../../../components/SectionHeading';
import { SmartLink } from '../../../components/SmartLink';
import { StoreImage } from '../../../components/StoreImage';
import type { StoreProductCard } from '../../../graphql/catalog';
import { useItemPicture } from '../../../lib/itemPicture';
import { useMoney } from '../../../lib/money';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import type { SectionProps } from './types';

type Banner = SectionProps['section']['items'][number];

/**
 * A banner opening a product's page takes the photo, name and price it was not
 * given from that product; `{price}` in its line is that product's price today.
 */
function filledFrom(item: Banner, product: StoreProductCard | undefined, money: (amount: number) => string): Banner {
  if (!product) return item;
  return { ...item, image_url: item.image_url || product.image_url, title: item.title || product.title, subtitle: item.subtitle.replaceAll('{price}', money(product.price)) || money(product.price) };
}

const TILE_SX = { position: 'relative', display: 'block', height: { xs: 260, md: 380 }, borderRadius: `${T.radius.tile}px`, overflow: 'hidden', bgcolor: T.brandTint, color: T.ink } as const;

/** The tile is a crop of its photo, so the picture fills it from the top: a pet's ears and face are never cut. */
const PHOTO_SX = { width: '100%', height: '100%', aspectRatio: 'auto', objectFit: 'cover', objectPosition: '50% 0%' } as const;

const CARD_SX = {
  position: 'absolute',
  left: 12,
  right: 12,
  bottom: 12,
  bgcolor: T.surface,
  borderRadius: `${T.radius.card - 4}px`,
  px: '16px',
  py: '12px',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
} as const;

/** One photo with its words on a card over its foot. */
function PhotoTile({ item }: Readonly<{ item: Banner }>) {
  const { t } = useStoreT();
  const { wide } = useItemPicture(item);
  const hasWords = Boolean(item.title || item.cta_label || item.eyebrow);
  return (
    <SmartLink to={item.link || paths.shop} underline="none" aria-label={hasWords ? undefined : t('ecommStore.home.viewOffer')} sx={TILE_SX}>
      <StoreImage src={wide} alt="" width={640} height={380} sx={PHOTO_SX} />
      {hasWords ? (
        <Stack component="span" direction="row" sx={CARD_SX}>
          <Stack component="span" sx={{ minWidth: 0 }}>
            {item.eyebrow ? <Typography component="span" sx={{ color: T.ctaInk, fontSize: '0.75rem', fontWeight: 700 }}>{item.eyebrow}</Typography> : null}
            {item.title ? <Typography component="span" sx={{ typography: 'h3', fontSize: '1.375rem' }}>{item.title}</Typography> : null}
            {item.subtitle ? <Typography component="span" sx={{ color: T.subtle, fontSize: '0.8125rem' }}>{item.subtitle}</Typography> : null}
            {item.cta_label ? <Typography component="span" sx={{ color: T.ctaInk, fontSize: '0.8125rem', fontWeight: 700 }}>{item.cta_label}</Typography> : null}
          </Stack>
          <ArrowForwardRoundedIcon sx={{ color: T.ctaInk, flexShrink: 0 }} aria-hidden />
        </Stack>
      ) : null}
    </SmartLink>
  );
}

/**
 * PROMO_BANNERS, "Photos & offers": photos side by side on a wide screen and
 * stacked on a phone, each opening its link. A banner that opens a product may
 * leave its photo, name and price to that product.
 */
export function PromoBannersSection({ section }: Readonly<SectionProps>) {
  const money = useMoney();
  if (section.items.length === 0) return null;
  const productAt = new Map(section.products.map((product) => [paths.product(product.slug), product]));
  const banners = section.items.map((item) => filledFrom(item, productAt.get(item.link), money));
  const columns = `repeat(${Math.min(banners.length, 3)}, minmax(0, 1fr))`;
  return (
    <Box component="section" aria-label={section.title || undefined}>
      {section.title ? <SectionHeading title={section.title} subtitle={section.subtitle} /> : null}
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: { xs: '12px', md: '20px' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: columns } }}>
        {banners.map((item) => (
          <Box component="li" key={item.id} sx={{ minWidth: 0 }}>
            <PhotoTile item={item} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
