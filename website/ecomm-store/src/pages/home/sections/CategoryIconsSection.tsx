import { Box, Typography } from '@mui/material';

import { SectionHeading } from '../../../components/SectionHeading';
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

const LINK_SX = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '8px',
  textAlign: 'center',
  color: T.ink,
  '&:hover .circle-name': { textDecoration: 'underline', textUnderlineOffset: '4px' },
  ...withMotion(HOP_SX),
} as const;

const PLATE_SX = {
  width: { xs: 72, md: 128 },
  maxWidth: '100%',
  aspectRatio: '1',
  borderRadius: '50%',
  bgcolor: T.brandTint,
  border: 1,
  borderColor: T.soft,
  overflow: 'hidden',
  display: 'grid',
  placeItems: 'center',
} as const;

/** A round picture, whole inside its circle, with its name under it. */
function CircleTile({ circle }: Readonly<{ circle: Circle }>) {
  const { wide } = useItemPicture(circle);
  return (
    <SmartLink to={circle.link || paths.shop} underline="none" sx={LINK_SX}>
      <Box sx={PLATE_SX}>
        <StoreImage className="circle-picture" src={wide} alt="" width={128} height={128} sx={{ width: '86%', height: '86%', aspectRatio: 'auto' }} />
      </Box>
      <Typography className="circle-name" sx={{ fontWeight: 700, fontSize: { xs: '0.75rem', md: '0.9375rem' } }}>
        {circle.title}
      </Typography>
    </SmartLink>
  );
}

/** CATEGORY_ICONS, "Shop by category": round shortcuts, four across on a phone and eight on a desktop. */
export function CategoryIconsSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const circles = circlesOf(section);
  if (circles.length === 0) return null;
  const title = section.title || t('ecommStore.home.categories');
  return (
    <Box component="section" aria-label={title}>
      <SectionHeading title={title} subtitle={section.subtitle} viewAll={paths.shop} viewAllLabel={t('ecommStore.home.all')} />
      <Box
        component="ul"
        sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: { xs: '8px', md: '16px' }, gridTemplateColumns: { xs: 'repeat(4, minmax(0, 1fr))', md: 'repeat(8, minmax(0, 1fr))' } }}
      >
        {circles.map((circle) => (
          <Box component="li" key={circle.id} sx={{ minWidth: 0 }}>
            <CircleTile circle={circle} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
