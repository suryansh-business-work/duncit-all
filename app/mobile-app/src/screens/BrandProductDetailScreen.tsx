import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { ProductFacts } from '@/components/brand-products/detail/ProductFacts';
import { ProductInsights } from '@/components/brand-products/detail/ProductInsights';
import { ProductPage } from '@/components/brand-products/ProductPage';
import { useBrandProduct } from '@/hooks/useBrandProduct';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { useThemeColors } from '@/hooks/useThemeColors';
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
  const { color: ink } = useThemeColors();
  useRefetchOnFocus(desk.refetch, 'BrandProductDetail');
  return (
    <ProductPage
      title={t('partners.listProductsPage.productDetails')}
      testID="brand-product-detail-screen"
      desk={desk}
      right={
        desk.product ? (
          <XStack
            testID="product-detail-edit"
            role="button"
            tabIndex={0}
            aria-label={t('shell.common.edit')}
            hitSlop={2}
            onPress={() => navigation.navigate('BrandProductEditor', { brandId, productId })}
            width={40}
            height={40}
            alignItems="center"
            justifyContent="center"
            borderRadius={20}
            backgroundColor="$surface"
            pressStyle={PRESS_STYLE.control}
          >
            <MaterialIcons name="edit" size={20} color={ink} />
          </XStack>
        ) : undefined
      }
    >
      {(product) => (
        <>
          <ProductFacts product={product} />
          <ProductInsights productId={product.id} />
        </>
      )}
    </ProductPage>
  );
}
