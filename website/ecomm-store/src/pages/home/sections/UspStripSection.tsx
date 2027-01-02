import { Box, Stack, Typography } from '@mui/material';
import PetsRoundedIcon from '@mui/icons-material/PetsRounded';

import { SectionHeading } from '../../../components/SectionHeading';
import { StoreImage } from '../../../components/StoreImage';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import type { SectionProps } from './types';

const MAX_DESKTOP_COLUMNS = 5;

const POINT_SX = { alignItems: 'center', gap: '12px', minWidth: 0, bgcolor: T.surface, border: 1, borderColor: T.border, borderRadius: `${T.radius.point}px`, p: '14px' } as const;

/** The point's own icon on a rounded plate, or a paw. Decorative: the title carries the meaning. */
function PointIcon({ src }: Readonly<{ src: string }>) {
  return (
    <Box aria-hidden sx={{ width: 48, height: 48, flexShrink: 0, borderRadius: `${T.radius.card - 4}px`, bgcolor: T.brandTint, display: 'grid', placeItems: 'center' }}>
      {src ? <StoreImage src={src} alt="" width={24} height={24} sx={{ width: 24, height: 24, objectFit: 'contain' }} /> : <PetsRoundedIcon sx={{ fontSize: 24, color: T.ctaInk }} />}
    </Box>
  );
}

/** USP_STRIP (why buy here): one card a point, its icon beside its title and line. Stacked on a phone, one row of up to five on a desktop. */
export function UspStripSection({ section }: Readonly<SectionProps>) {
  if (section.items.length === 0) return null;
  const columns = Math.min(section.items.length, MAX_DESKTOP_COLUMNS);
  return (
    <Box component="section" aria-label={section.title || undefined}>
      {section.title ? <SectionHeading title={section.title} subtitle={section.subtitle} /> : null}
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: { xs: '10px', md: '20px' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: `repeat(${columns}, minmax(0, 1fr))` } }}>
        {section.items.map((item) => (
          <Stack component="li" key={item.id} direction="row" sx={POINT_SX}>
            <PointIcon src={item.image_url} />
            <Stack sx={{ minWidth: 0, gap: '2px' }}>
              <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', lineHeight: 1.3 }}>{item.title}</Typography>
              {item.subtitle ? <Typography sx={{ color: T.subtle, fontSize: '0.8125rem', lineHeight: 1.25 }}>{item.subtitle}</Typography> : null}
            </Stack>
          </Stack>
        ))}
      </Box>
    </Box>
  );
}
