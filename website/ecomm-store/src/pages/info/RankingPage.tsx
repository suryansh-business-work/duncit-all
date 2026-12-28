import { Box, Stack, Typography } from '@mui/material';

import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';

/** What decides the default order, strongest first: the RELEVANCE sort of store.catalog.service.ts. Keep the two alike. */
const FACTORS = ['inStock', 'featured', 'rank', 'sold', 'newest'] as const;

const MORE = ['search', 'sort', 'bestseller'] as const;

/** /how-we-order-products: why one product stands before another. */
export function RankingPage() {
  const { t } = useStoreT();
  usePageSeo(t('ecommStore.ranking.title'), t('ecommStore.ranking.intro'));
  return (
    <Stack spacing={3} sx={{ maxWidth: 820, mx: 'auto' }}>
      <Typography variant="h1">{t('ecommStore.ranking.title')}</Typography>
      <Typography>{t('ecommStore.ranking.intro')}</Typography>
      <Box component="section">
        <Typography variant="h3" component="h2">
          {t('ecommStore.ranking.defaultTitle')}
        </Typography>
        <Box component="ol" sx={{ pl: 3 }}>
          {FACTORS.map((factor) => (
            <Typography component="li" key={factor}>
              {t(`ecommStore.ranking.${factor}`)}
            </Typography>
          ))}
        </Box>
      </Box>
      {MORE.map((part) => (
        <Box component="section" key={part}>
          <Typography variant="h3" component="h2">
            {t(`ecommStore.ranking.${part}Title`)}
          </Typography>
          <Typography>{t(`ecommStore.ranking.${part}Body`)}</Typography>
        </Box>
      ))}
    </Stack>
  );
}
