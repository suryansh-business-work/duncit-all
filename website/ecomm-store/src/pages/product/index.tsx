import { useEffect, useRef } from 'react';
import { useParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import { markdownToPlainText, parseApiError } from '@duncit/utils';

import { PageSkeleton } from '../../components/PageSkeleton';
import { STORE_PRODUCT, RECORD_VIEW, type StoreProduct } from '../../graphql/product';
import { logFailure } from '../../lib/log';
import { paths } from '../../lib/paths';
import { rememberViewed } from '../../lib/recentlyViewed';
import { firstFilled } from '../../lib/text';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { SECTION_GAP } from '../../theme/layout';
import { NotFoundContent } from '../info/NotFoundPage';
import { ShelfHeading } from '../shelf/ShelfHeading';
import { BuyBox } from './buy-box';
import { RecentlyViewed, RelatedProducts } from './MoreProducts';
import { ProductDetails } from './ProductDetails';
import { ProductFaqs } from './ProductFaqs';
import { ProductGallery } from './product-gallery';
import { ProductPairs } from './ProductPairs';
import { ProductReviews } from './reviews';
import { ProductPitch, ProductTitleBlock } from './ProductTitleBlock';
import { useVariantSelection } from './useVariantSelection';
import { VariantPicker } from './VariantPicker';

/** Photos for the chosen variant first, then the product's own, without repeats. */
const galleryFor = (product: StoreProduct, variantImages: string[]): string[] => {
  const all = [...variantImages, ...product.images, product.image_url].filter(Boolean);
  return [...new Set(all)];
};

function ProductView({ product }: Readonly<{ product: StoreProduct }>) {
  const selection = useVariantSelection(product);
  const images = galleryFor(product, selection.variant?.images ?? []);
  const crumbs = product.breadcrumbs.map((b) => ({ label: b.name, to: paths.category(b.slug) }));
  const picker = product.has_variants ? (
    <VariantPicker options={product.options} selection={selection.selection} stateOf={selection.stateOf} onChoose={selection.choose} photoOf={selection.photoOf} />
  ) : null;
  return (
    <Box>
      <Box
        sx={{
          display: 'grid',
          alignItems: 'start',
          pt: { md: '12px' },
          gap: { xs: '16px', md: '56px' },
          // minmax(0, ...): the gallery's off-screen slides must not widen the column past the phone.
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 640fr) minmax(0, 584fr)' },
        }}
      >
        <ProductGallery images={images} title={product.title} />
        <Box>
          <ShelfHeading title={product.title} crumbs={crumbs} breadcrumbsOnly homeCrumb />
          <ProductTitleBlock product={product} />
          <BuyBox product={product} variant={selection.variant} picker={picker} />
          <ProductPitch product={product} />
        </Box>
      </Box>
      <Stack sx={{ gap: SECTION_GAP, pt: SECTION_GAP }}>
        <ProductPairs product={product} variant={selection.variant} />
        <ProductDetails product={product} />
        {product.faqs.length > 0 ? <ProductFaqs faqs={product.faqs} /> : null}
        <ProductReviews product={product} />
        <RelatedProducts productId={product.id} />
        <RecentlyViewed currentId={product.id} />
      </Stack>
    </Box>
  );
}

/** /p/:slug: one product, counted as viewed once per visit. */
export function ProductPage() {
  const { t } = useStoreT();
  const { slug = '' } = useParams();
  const { data, loading, error } = useQuery(STORE_PRODUCT, { variables: { slug } });
  const [recordView] = useMutation(RECORD_VIEW);
  const product = data?.storeProduct;
  const recorded = useRef('');
  usePageSeo(firstFilled(product?.seo_title, product?.title), firstFilled(product?.seo_description, markdownToPlainText(product?.short_description)));

  useEffect(() => {
    if (!product || recorded.current === product.id) return;
    recorded.current = product.id;
    rememberViewed(product.id);
    recordView({ variables: { product_id: product.id } }).catch(logFailure('product', 'recordView'));
  }, [product, recordView]);

  if (loading && !product) return <PageSkeleton of="product" />;
  if (error) return <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert>;
  if (!product) return <NotFoundContent />;
  return <ProductView key={product.id} product={product} />;
}
