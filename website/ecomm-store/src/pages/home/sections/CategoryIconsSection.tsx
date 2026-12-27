import { Box, Typography } from '@mui/material';

import { Rail } from '../../../components/rail';
import { SmartLink } from '../../../components/SmartLink';
import { StoreImage } from '../../../components/StoreImage';
import { useItemPicture } from '../../../lib/itemPicture';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { withMotion } from '../../../theme/motion';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import type { SectionProps } from './types';

interface Circle {
  id: string;
  title: string;
  link: string;
  image_url: string;
  dark_image_url: string;
}

/** The circles the operator built, or one per aisle. */
function circlesOf({ items, categories }: SectionProps['section']): Circle[] {
  if (items.length > 0) return items;
  return categories.map((category) => ({ id: category.id, title: category.name, link: paths.category(category.slug), image_url: category.image_url, dark_image_url: '' }));
}

/** Pointed at, the picture gives one small hop. */
const HOP_SX = {
  '@keyframes circleHop': { '0%, 100%': { transform: 'none' }, '40%': { transform: 'translateY(-10%) rotate(-4deg)' }, '70%': { transform: 'translateY(2%) rotate(2deg)' } },
  '&:hover .circle-picture, &:focus-visible .circle-picture': { animation: 'circleHop 460ms ease-out' },
} as const;

/** A round picture, whole inside its circle, with its name under it. */
function CircleTile({ circle }: Readonly<{ circle: Circle }>) {
  const { wide } = useItemPicture(circle);
  return (
    <SmartLink to={circle.link || paths.shop} underline="none" sx={{ display: 'block', textAlign: 'center', '&:hover .circle-name': { textDecoration: 'underline', textUnderlineOffset: '4px' }, ...withMotion(HOP_SX) }}>
      <Box sx={{ aspectRatio: '1', borderRadius: '50%', bgcolor: T.brandTint, overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
        <StoreImage className="circle-picture" src={wide} alt="" width={160} height={160} sx={{ width: '94%' }} />
      </Box>
      <Typography className="circle-name" sx={{ mt: '14px', fontWeight: 500, fontSize: { xs: '0.9375rem', md: '1.0625rem' } }}>
        {circle.title}
      </Typography>
    </SmartLink>
  );
}

/** CATEGORY_ICONS, "Shop by category": a row of round shortcuts that scrolls when it does not fit. */
export function CategoryIconsSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const circles = circlesOf(section);
  if (circles.length === 0) return null;
  return (
    <Rail
      title={section.title || t('ecommStore.home.categories')}
      subtitle={section.subtitle}
      viewAll={paths.shop}
      cardWidth={{ xs: 112, md: 176 }}
      gap={{ xs: '16px', md: '28px' }}
      items={circles.map((circle) => ({ key: circle.id, node: <CircleTile circle={circle} /> }))}
    />
  );
}
