import { Box, Typography } from '@mui/material';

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

/** A banner opening a product's page takes the photo, name and price it was not given from that product. */
function filledFrom(item: Banner, product: StoreProductCard | undefined, money: (amount: number) => string): Banner {
  if (!product) return item;
  return { ...item, image_url: item.image_url || product.image_url, title: item.title || product.title, subtitle: item.subtitle || money(product.price) };
}

/** One of several shares their tall frame; a picture on its own keeps its own shape. Neither is ever cut. */
function PromoPicture({ item, alone }: Readonly<{ item: Banner; alone: boolean }>) {
  const { wide } = useItemPicture(item);
  return (
    <Box sx={{ borderRadius: { xs: `${T.radius.panel}px`, md: `${T.radius.card}px` }, overflow: 'hidden', bgcolor: T.brandTint }}>
      <StoreImage src={wide} alt="" width={alone ? 1280 : 466} height={490} sx={alone ? { aspectRatio: 'auto' } : {}} />
    </Box>
  );
}

const columns = (count: number) => `repeat(${Math.min(count, 3)}, minmax(0, 1fr))`;

/**
 * PROMO_BANNERS, "Photos & offers": up to three tall photos a row, each opening
 * its link, with its words under the photo. On a phone the first runs the full
 * width and the rest pair up. A banner that opens a product may leave its
 * photo, name and price to that product.
 */
export function PromoBannersSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const money = useMoney();
  if (section.items.length === 0) return null;
  const productAt = new Map(section.products.map((product) => [paths.product(product.slug), product]));
  const banners = section.items.map((item) => filledFrom(item, productAt.get(item.link), money));
  return (
    <Box component="section" aria-label={section.title || undefined}>
      {section.title ? <SectionHeading title={section.title} subtitle={section.subtitle} /> : null}
      <Box
        component="ul"
        sx={{
          listStyle: 'none',
          p: 0,
          m: 0,
          display: 'grid',
          columnGap: { xs: '14px', md: '24px' },
          rowGap: '24px',
          gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: columns(banners.length) },
          '& > li:first-of-type': { gridColumn: { xs: '1 / -1', md: 'auto' } },
        }}
      >
        {banners.map((item) => (
          <li key={item.id}>
            <SmartLink to={item.link || paths.shop} underline="none" aria-label={item.title || item.cta_label || item.eyebrow ? undefined : t('ecommStore.home.viewOffer')} sx={{ display: 'block' }}>
              <PromoPicture item={item} alone={banners.length === 1} />
              {item.eyebrow ? <Typography sx={{ color: T.subtle, mt: '16px', mb: '-12px' }}>{item.eyebrow}</Typography> : null}
              {item.title ? <Typography sx={{ mt: '16px', ...(banners.length === 1 ? { typography: 'h2' } : { fontWeight: 500, fontSize: { xs: '1rem', md: '1.125rem' } }) }}>{item.title}</Typography> : null}
              {item.subtitle ? <Typography sx={{ color: T.subtle, fontSize: { xs: '0.9375rem', md: '1rem' } }}>{item.subtitle}</Typography> : null}
              {item.cta_label ? <Typography sx={{ mt: '8px', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '4px' }}>{item.cta_label}</Typography> : null}
            </SmartLink>
          </li>
        ))}
      </Box>
    </Box>
  );
}
