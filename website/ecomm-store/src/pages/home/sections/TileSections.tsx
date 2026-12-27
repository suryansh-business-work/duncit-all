import { Link as RouterLink } from 'react-router';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';

import { SectionHeading } from '../../../components/SectionHeading';
import { StoreImage } from '../../../components/StoreImage';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import type { SectionProps } from './types';

/** Aisles as sand tiles with their photo. */
export function CategoryGridSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  if (section.categories.length === 0) return null;
  const title = section.title || t('ecommStore.home.categories');
  return (
    <Box component="section" aria-label={title}>
      <SectionHeading title={title} subtitle={section.subtitle} />
      <Box
        component="ul"
        sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: `repeat(${Math.min(Math.max(section.categories.length, 4), 6)}, minmax(0, 1fr))` } }}
      >
        {section.categories.map((category) => (
          <Box component="li" key={category.id}>
            <ButtonBase
              component={RouterLink}
              to={paths.category(category.slug)}
              sx={{ width: '100%', borderRadius: `${T.radius.card}px`, bgcolor: T.brandTint, p: '14px', display: 'block', textAlign: 'center' }}
            >
              <StoreImage src={category.image_url} alt="" width={280} height={280} />
              <Typography sx={{ fontWeight: 600, py: '8px' }}>{category.name}</Typography>
            </ButtonBase>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** Brand logos, whole, on square white panels, each opening that brand's shelf. */
export function BrandsSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  if (section.brands.length === 0) return null;
  const title = section.title || t('ecommStore.home.brands');
  return (
    <Box component="section" aria-label={title}>
      <SectionHeading title={title} subtitle={section.subtitle} viewAll={paths.brands} />
      <Stack component="ul" direction="row" spacing={1.5} sx={{ listStyle: 'none', p: 0, m: 0, overflowX: 'auto', pb: 1 }}>
        {section.brands.map((brand) => (
          <Stack component="li" key={brand.id} sx={{ flexShrink: 0 }}>
            <ButtonBase component={RouterLink} to={paths.brand(brand.slug)} sx={{ borderRadius: `${T.radius.card}px`, flexDirection: 'column', gap: 1, p: 1, width: 152 }}>
              <Box sx={{ width: 136, borderRadius: `${T.radius.card}px`, bgcolor: T.surface, border: 1, borderColor: T.border, overflow: 'hidden' }}>
                <StoreImage src={brand.logo_url} alt="" width={136} height={136} />
              </Box>
              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                {brand.name}
              </Typography>
            </ButtonBase>
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}
