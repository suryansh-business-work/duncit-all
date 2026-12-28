import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';

import { PageSkeleton } from '../../components/PageSkeleton';
import { StoreImage } from '../../components/StoreImage';
import { STORE_BRANDS } from '../../graphql/catalog';
import { paths } from '../../lib/paths';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { ShelfHeading } from '../shelf/ShelfHeading';

/** /brands: every brand on the shelf, each with its whole logo on a square panel. */
export function BrandsPage() {
  const { t } = useStoreT();
  usePageSeo(t('ecommStore.menu.brands'), t('ecommStore.brands.intro'));
  const { data, loading } = useQuery(STORE_BRANDS);
  const brands = data?.storeBrands ?? [];
  return (
    <Stack sx={{ gap: { xs: '28px', md: '40px' } }}>
      <ShelfHeading title={t('ecommStore.menu.brands')} description={t('ecommStore.brands.intro')} />
      {loading && brands.length === 0 ? <PageSkeleton of="cards" /> : null}
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: { xs: '16px', md: '24px' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
        {brands.map((brand) => (
          <Box component="li" key={brand.id}>
            <ButtonBase
              component={RouterLink}
              to={paths.brand(brand.slug)}
              sx={{ width: '100%', height: '100%', justifyContent: 'flex-start', textAlign: 'left', gap: { xs: '16px', md: '28px' }, p: { xs: '14px', md: '20px' }, borderRadius: `${T.radius.card}px`, bgcolor: T.brandTint, color: T.ink }}
            >
              <Box sx={{ width: { xs: 112, md: 176 }, flexShrink: 0, borderRadius: `${T.radius.panel}px`, bgcolor: T.surface, overflow: 'hidden' }}>
                <StoreImage src={brand.logo_url} alt="" width={176} height={176} />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="h2" sx={{ fontSize: { xs: '1.5rem', md: '2rem' } }}>
                  {brand.name}
                </Typography>
                {brand.tagline ? <Typography sx={{ color: T.muted, mt: '6px' }}>{brand.tagline}</Typography> : null}
                <Typography sx={{ mt: '12px', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '4px' }}>{t('ecommStore.brands.shop', { vars: { name: brand.name } })}</Typography>
              </Box>
            </ButtonBase>
          </Box>
        ))}
      </Box>
    </Stack>
  );
}
