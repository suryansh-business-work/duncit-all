import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { ProductReviews } from '@/components/brand-products/detail/ProductReviews';
import { ListingForm } from '@/components/brand-products/editor/ListingForm';
import { ProductPage } from '@/components/brand-products/ProductPage';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { useBrandProduct } from '@/hooks/useBrandProduct';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

interface FormProps {
  brandId: string;
  product: BrandProduct | null;
}

function EditorForm({ brandId, product }: Readonly<FormProps>) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <ListingForm
      brandId={brandId}
      product={product}
      onSaved={() =>
        navigation.popTo('BrandProducts', { brandId, notice: product ? 'updated' : 'submitted' })
      }
      onOpenPickups={() => navigation.navigate('BrandWarehouses', { brandId })}
    />
  );
}

/** A saved listing: read first, then edited, with its reviews below. */
function EditListing({ brandId, productId }: Readonly<{ brandId: string; productId: string }>) {
  const { t } = useTranslation();
  const desk = useBrandProduct(brandId, productId);
  return (
    <ProductPage
      title={desk.product?.product_name ?? t('partners.listProductsPage.editProduct')}
      testID="brand-product-editor-screen"
      desk={desk}
    >
      {(product) => (
        <>
          <EditorForm key={product.id} brandId={brandId} product={product} />
          <ProductReviews productId={product.id} />
        </>
      )}
    </ProductPage>
  );
}

/**
 * Brand Studio → add a product or edit one (/ecomm-brand/:brandId/products/new
 * and /:productId). Partner app twin: ProductListingEditorPage.
 */
export function BrandProductEditorScreen() {
  const { t } = useTranslation();
  const { brandId, productId } =
    useRoute<RouteProp<RootStackParamList, 'BrandProductEditor'>>().params;
  if (productId) return <EditListing brandId={brandId} productId={productId} />;
  return (
    <StackScreen
      title={t('partners.listProductsPage.newProduct')}
      testID="brand-product-editor-screen"
    >
      <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <YStack paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          <EditorForm brandId={brandId} product={null} />
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
