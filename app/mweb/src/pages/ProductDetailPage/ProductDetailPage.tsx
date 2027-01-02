import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import { useEntityPageMeta } from '../../app/pageMeta';
import { useQuery } from '@apollo/client/react';
import { useNavigate, useParams } from 'react-router';
import { Alert, Box, CircularProgress, Stack } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import { canOrderProduct, productTermRows, struckMrp } from '@duncit/utils';
import { formatDate } from '../../utils/dateFormat';
import MomentLightbox from '../../components/moments/MomentLightbox';
import BrandDetailDialog from '../pod-details-page/BrandDetailDialog';
import ProductReviews from '../pod-details-page/ProductReviews';
import { formatRupees, productSpecs } from '../pod-details-page/product-specs';
import { PUBLIC_PRODUCT } from '../pod-details-page/queries';
import ProductGallery from '../product-detail-page/ProductGallery';
import ProductInfoCard from '../product-detail-page/ProductInfoCard';
import ProductBuyBar from '../product-detail-page/ProductBuyBar';
import ProductFacts from '../product-detail-page/ProductFacts';
import ProductSellerInfo from '../product-detail-page/ProductSellerInfo';
import ProductTopBar from '../product-detail-page/ProductTopBar';
import BrandPill from '../product-detail-page/BrandPill';
import ProductHeadline from '../product-detail-page/ProductHeadline';
import { useProductCartLine } from '../product-detail-page/useProductCartLine';
import { useShopOrdering } from '../../hooks/useShopOrdering';
import { useTranslation } from '../../i18n/useTranslation';
import { PODS_FOR_PRODUCT } from './queries';
import PodAvailabilityNotice from './PodAvailabilityNotice';
import VariantPills from './VariantPills';
import { shownImages } from './productDetailView';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** Standalone product detail page (Pod Shop browse → tap a product). The hero
 * carousel, then brand, name, price, variant chips, delivery / return / seller
 * and the description, with quantity and "Add to cart" in a sticky bottom bar —
 * variant chips swap the shown price/stock/images exactly like the pod dialog. */
export default function ProductDetailPage() {
  const { t } = useTranslation();
  const { productId = '' } = useParams();
  const navigate = useNavigate();
  const [variantId, setVariantId] = useState<string | null>(null);
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const [brandOpen, setBrandOpen] = useState<string | null>(null);
  const ordering = useShopOrdering();
  const { data, loading, error } = useQuery<any>(PUBLIC_PRODUCT, {
    variables: { id: productId },
    skip: !productId,
    fetchPolicy: 'cache-first',
  });
  const {
    data: podData,
    loading: podsLoading,
    error: podError,
    refetch: refetchPods,
  } = useQuery<any>(PODS_FOR_PRODUCT, {
    variables: { id: productId },
    skip: !productId,
    fetchPolicy: 'cache-and-network',
  });
  useEffect(() => {
    if (error) logs.mWeb.error('ProductDetailPage', 'loadProduct', { error, productId });
  }, [error, productId]);
  useEffect(() => {
    if (podError) logs.mWeb.error('ProductDetailPage', 'loadPods', { error: podError, productId });
  }, [podError, productId]);

  const product = data?.publicInventoryProduct;
  useEntityPageMeta(product?.name);
  const variants: any[] = product?.variants ?? [];
  const selectedVariant = variants.find((v) => v.id === variantId) ?? variants[0] ?? null;
  const images = shownImages(product, selectedVariant);
  const price = selectedVariant?.unit_cost ?? product?.unit_cost ?? 0;
  const mrp = struckMrp(product, selectedVariant, price);
  // `product` is undefined while loading and after a failed read — the loading
  // and error states render below, so there are no specs to build yet.
  let specs: ReturnType<typeof productSpecs> = [];
  if (product) {
    specs = [
      ...productSpecs(selectedVariant ? { ...product, ...selectedVariant } : product),
      ...productTermRows(product, { t, formatDate }),
    ];
  }

  // Auto-pick the cheapest live pod that stocks the product so the buyer can add
  // it here (the pod stays invisible — the product is the hero, per req 3).
  const pods: any[] = [...(podData?.podsForProduct ?? [])];
  pods.sort((a, b) => a.unit_cost - b.unit_cost);
  const pod = pods[0] ?? null;
  // View only until Duncit can take shop orders: the product shows, buying does not.
  const comingSoon = !canOrderProduct(ordering, productId);
  const { lineKey, lineQuantity, updateQuantity } = useProductCartLine(productId, pod, selectedVariant);

  if (loading && !product)
    return (
      <Stack sx={{ alignItems: 'center', p: 6 }} data-testid="product-detail-loading">
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  if (error)
    return (
      <Alert severity="error" sx={{ m: `${spacing.screen}px` }} data-testid="product-detail-error">
        {t('mweb.productDetailPage.loadError')}
      </Alert>
    );
  if (!product)
    return (
      <Alert severity="info" sx={{ m: `${spacing.screen}px` }} data-testid="product-detail-not-found">
        {t('mweb.productDetailPage.productNotFound')}
      </Alert>
    );

  const brand = product.brand_name ? { id: product.brand_id, name: product.brand_name } : null;

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', minHeight: '100%', bgcolor: 'background.paper' }}
      data-testid="product-detail-screen"
    >
      <Box sx={{ position: 'relative' }}>
        <ProductTopBar productId={productId} name={product.product_name} />
        {images.length > 0 ? (
          <ProductGallery images={images} alt={product.product_name} onZoom={setZoomIndex} />
        ) : (
          <Box sx={{ height: 96 }} />
        )}
      </Box>
      <Stack
        spacing={1.75}
        sx={{
          position: 'relative',
          flex: 1,
          mt: -2.75,
          px: `${spacing.screen}px`,
          py: 2.5,
          bgcolor: 'background.paper',
          borderRadius: '24px 24px 0 0',
          ...RISE_CHILDREN_SX,
        }}
      >
        <ProductHeadline brandName={brand?.name} name={product.product_name} price={price} mrp={mrp} />
        {variants.length > 0 && (
          <VariantPills variants={variants} selectedId={selectedVariant?.id} onSelect={setVariantId} />
        )}
        {brand && <BrandPill brandName={brand.name} brandId={brand.id} onOpen={setBrandOpen} />}
        <Box>
          <ProductFacts
            line={
              pod
                ? {
                    product_id: productId,
                    pod_id: pod.pod_id,
                    ...(selectedVariant ? { variant_id: selectedVariant.id } : {}),
                  }
                : null
            }
            returnDays={product.return_window_days}
            terms={product.pod_shop_terms}
            brand={brand}
            onBrand={setBrandOpen}
          />
        </Box>
        <ProductInfoCard
          description={product.description || product.short_description || t('mweb.productDetailPage.noDescription')}
          specs={specs}
        />
        <ProductSellerInfo terms={product.pod_shop_terms} />
        {comingSoon ? (
          <Alert severity="info" data-testid="product-detail-coming-soon">
            <strong>{t('mweb.shop.comingSoon')}.</strong> {t('mweb.shop.comingSoonNote')}
          </Alert>
        ) : (
          !pod &&
          !(podsLoading && !podError) && <PodAvailabilityNotice failed={!!podError} onRetry={() => refetchPods()} />
        )}
        <ProductReviews productId={product.id} />
      </Stack>
      {pod ? (
        <ProductBuyBar
          // One bar per cart line: another variant is another line, not this one emptied.
          key={`${pod.pod_id}:${lineKey}`}
          name={product.product_name}
          price={price}
          inCart={lineQuantity}
          maxQuantity={pod.available_count}
          comingSoon={comingSoon}
          onUpdate={updateQuantity}
        />
      ) : null}
      <MomentLightbox
        moments={images.map((url: string) => ({ url }))}
        index={zoomIndex}
        onClose={() => setZoomIndex(null)}
        onIndexChange={setZoomIndex}
      />
      <BrandDetailDialog brandId={brandOpen} onClose={() => setBrandOpen(null)} />
    </Box>
  );
}
