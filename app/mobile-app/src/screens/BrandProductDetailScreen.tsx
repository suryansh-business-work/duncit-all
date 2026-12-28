import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { ProductAnalytics } from '@/components/brand-products/detail/ProductAnalytics';
import { ProductFacts } from '@/components/brand-products/detail/ProductFacts';
import { ProductReviews } from '@/components/brand-products/detail/ProductReviews';
import { ProductPage } from '@/components/brand-products/ProductPage';
import { DuncitButton } from '@/components/DuncitButton';
import { useBrandProduct } from '@/hooks/useBrandProduct';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * Brand Studio → one listing (/ecomm-brand/:brandId/products/:productId/view):
 * what is on file, how it is doing and what shoppers say. Partner app twin:
 * ProductDetailPage.
 */
export function BrandProductDetailScreen() {
  const { t } = useTranslation();
  const { brandId, productId } =
    useRoute<RouteProp<RootStackParamList, 'BrandProductDetail'>>().params;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const desk = useBrandProduct(brandId, productId);
  useRefetchOnFocus(desk.refetch, 'BrandProductDetail');
  return (
    <ProductPage
      title={t('partners.listProductsPage.productDetails')}
      testID="brand-product-detail-screen"
      desk={desk}
      right={
        desk.product ? (
          <DuncitButton
            label={t('shell.common.edit')}
            variant="outline"
            size="sm"
            testID="product-detail-edit"
            onPress={() => navigation.navigate('BrandProductEditor', { brandId, productId })}
          />
        ) : undefined
      }
    >
      {(product) => (
        <>
          <ProductFacts product={product} />
          <ProductAnalytics productId={product.id} />
          <ProductReviews productId={product.id} />
        </>
      )}
    </ProductPage>
  );
}
