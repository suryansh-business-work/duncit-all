import { useRoute, type RouteProp } from '@react-navigation/native';

import { ProductSettingsForm } from '@/components/brand-products/detail/ProductSettingsForm';
import { ProductPage } from '@/components/brand-products/ProductPage';
import { useBrandProduct } from '@/hooks/useBrandProduct';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/** Brand Studio → one listing's low-stock alert and return window. Partner app twin: ProductSettingsPage. */
export function BrandProductSettingsScreen() {
  const { t } = useTranslation();
  const { brandId, productId } =
    useRoute<RouteProp<RootStackParamList, 'BrandProductSettings'>>().params;
  const desk = useBrandProduct(brandId, productId);
  const name = desk.product?.product_name ?? t('partners.listProductsPage.product');
  return (
    <ProductPage
      title={t('partners.listProductsPage.settingsTitle', { vars: { name } })}
      testID="brand-product-settings-screen"
      desk={desk}
      ownScroll
    >
      {(product) => <ProductSettingsForm key={product.id} product={product} />}
    </ProductPage>
  );
}
