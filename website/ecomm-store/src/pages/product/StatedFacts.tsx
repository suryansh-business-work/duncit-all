import { Box, Typography } from '@mui/material';

import { FactRow } from '../../components/FactRow';
import type { StoreProduct } from '../../graphql/product';
import { useStoreT } from '../../i18n';

/** Who sells and makes the product, where it comes from and how long it keeps. A fact nobody has stated is left out. */
export function StatedFacts({ product }: Readonly<{ product: StoreProduct }>) {
  const { t } = useStoreT();
  const { facts } = product;
  const days = facts.shelf_life_days ?? 0;
  const rows = [
    { key: 'seller', text: facts.seller },
    { key: 'manufacturer', text: facts.manufacturer },
    { key: 'importer', text: facts.importer },
    { key: 'countryOfOrigin', text: facts.country_of_origin },
    { key: 'netQuantity', text: facts.net_quantity },
    { key: 'bestBefore', text: facts.best_before },
    { key: 'shelfLife', text: days > 0 ? t('ecommStore.facts.shelfLifeDays', { count: days }) : '' },
    { key: 'customerCare', text: facts.customer_care },
    { key: 'returnShipping', text: product.returnable ? facts.return_shipping : '' },
    { key: 'warranty', text: facts.warranty },
  ].filter((row) => row.text !== '');
  if (rows.length === 0) return null;
  return (
    <Box data-testid="product-stated-facts" sx={{ pt: '24px' }}>
      <Typography variant="h3" sx={{ pb: '12px' }}>
        {t('ecommStore.facts.title')}
      </Typography>
      <Box component="dl" sx={{ m: 0 }}>
        {rows.map((row) => (
          <FactRow key={row.key} name={t(`ecommStore.facts.${row.key}`)} text={row.text} />
        ))}
      </Box>
    </Box>
  );
}
