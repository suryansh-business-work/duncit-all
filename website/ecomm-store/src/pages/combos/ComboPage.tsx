import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { parseApiError } from '@duncit/utils';

import { PageSkeleton } from '../../components/PageSkeleton';
import { ComboBuy } from '../../components/combos/ComboBuy';
import { ComboCard } from '../../components/combos/ComboCard';
import { ComboItems } from '../../components/combos/ComboItems';
import { ComboTray } from '../../components/combos/ComboTray';
import { ProductGrid } from '../../components/ProductGrid';
import { Rail } from '../../components/rail';
import { SectionHeading } from '../../components/SectionHeading';
import { STORE_PRODUCTS_BY_IDS } from '../../graphql/catalog';
import type { StoreCombo } from '../../graphql/combo-fields';
import { STORE_COMBO } from '../../graphql/combos';
import { paths } from '../../lib/paths';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { SECTION_GAP } from '../../theme/layout';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { NotFoundContent } from '../info/NotFoundPage';
import { ShelfHeading } from '../shelf/ShelfHeading';

/** The set itself: everything in it on one tray, and what it costs together. */
function TheSet({ combo }: Readonly<{ combo: StoreCombo }>) {
  return (
    <Box sx={{ display: 'grid', alignItems: 'center', gap: { xs: '24px', md: '56px' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.25fr) minmax(0, 1fr)' } }}>
      <Box sx={{ borderRadius: `${T.radius.card}px`, overflow: 'hidden' }}>
        <ComboTray combo={combo} large />
      </Box>
      <Stack sx={{ gap: '18px' }}>
        <Typography variant="h1">{combo.name}</Typography>
        {combo.description ? <Typography sx={{ color: T.muted, fontSize: { md: '1.125rem' } }}>{combo.description}</Typography> : null}
        <ComboItems combo={combo} prices />
        <ComboBuy combo={combo} />
      </Stack>
    </Box>
  );
}

/** The products of the set as ordinary cards: open one, or add it on its own. */
function EachProduct({ combo }: Readonly<{ combo: StoreCombo }>) {
  const { t } = useStoreT();
  const { data } = useQuery(STORE_PRODUCTS_BY_IDS, { variables: { ids: combo.items.map((item) => item.product_id) } });
  const products = data?.storeProductsByIds ?? [];
  if (products.length === 0) return null;
  return (
    <Box component="section" aria-label={t('ecommStore.combos.inTheSet')}>
      <SectionHeading title={t('ecommStore.combos.inTheSet')} subtitle={t('ecommStore.combos.inTheSetNote')} />
      <ProductGrid products={products} />
    </Box>
  );
}

/** /combos/:slug: one set, each of its products to open or add alone, and the other sets. */
export function ComboPage() {
  const { t } = useStoreT();
  // The route only matches an address that has one.
  const { slug } = useParams() as { slug: string };
  const { data, loading, error } = useQuery(STORE_COMBO, { variables: { slug } });
  const combo = data?.storeCombo;
  usePageSeo(combo?.name ?? t('ecommStore.combos.title'), combo?.description);
  if (loading && !data) return <PageSkeleton of="product" />;
  if (error) return <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert>;
  if (!data?.storeCombo) return <NotFoundContent />;
  const others = data.storeCombos.filter((other) => other.id !== data.storeCombo?.id);
  return (
    <Stack sx={{ gap: SECTION_GAP }}>
      <Stack sx={{ gap: '20px' }}>
        <ShelfHeading title={data.storeCombo.name} crumbs={[{ to: paths.combos, label: t('ecommStore.combos.title') }]} breadcrumbsOnly />
        <TheSet combo={data.storeCombo} />
      </Stack>
      <EachProduct combo={data.storeCombo} />
      {others.length > 0 ? <Rail title={t('ecommStore.combos.others')} viewAll={paths.combos} cardWidth={{ xs: 300, md: 400 }} items={others.map((other) => ({ key: other.id, node: <ComboCard combo={other} /> }))} /> : null}
    </Stack>
  );
}
