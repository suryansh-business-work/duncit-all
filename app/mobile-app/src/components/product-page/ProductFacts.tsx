import { useEffect, useMemo } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { podShopDeliveryText, REFUND_POLICY_SLUG, type PodShopTermsView } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { ProductFactRow } from '@/components/product-page/ProductFactRow';
import { useDeliveryAddress } from '@/hooks/useDeliveryAddress';
import { useProductShippingQuote } from '@/hooks/useProductShippingQuote';
import { useSession } from '@/hooks/useSession';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { formatRupees } from '@/utils/product-specs';

interface Props {
  /** The cart line a delivery quote would ship, or null while no pod stocks it. */
  line: { product_id: string; pod_id: string; variant_id?: string } | null;
  returnDays?: number | null;
  /** The brand's delivery terms; left out, the row reads as the quote alone. */
  terms?: PodShopTermsView | null;
  brand?: { id?: string | null; name: string } | null;
  onBrand: (brandId: string) => void;
}

/** A bold text link inside a fact row. */
function FactLink({
  testID,
  label,
  onPress,
}: Readonly<{ testID: string; label: string; onPress: () => void }>) {
  return (
    <YStack
      testID={testID}
      role="link"
      tabIndex={0}
      aria-label={label}
      onPress={onPress}
      minHeight={32}
      justifyContent="center"
      pressStyle={PRESS_STYLE.inline}
    >
      <Text fontSize={14} fontWeight="700" color="$primary">
        {label}
      </Text>
    </YStack>
  );
}

/** Delivery, return and seller, each one line with the detail behind it. RN
 * twin of mWeb's ProductFacts. */
export function ProductFacts({ line, returnDays, terms, brand, onBrand }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { isAuthenticated } = useSession();
  const { selected, reload } = useDeliveryAddress(isAuthenticated);
  // An address added or changed in the address book is quoted on the way back.
  useEffect(() => navigation.addListener('focus', reload), [navigation, reload]);
  const pincode = selected?.pincode ?? '';
  const items = useMemo(() => (line ? [{ ...line, quantity: 1 }] : []), [line]);
  const { quote } = useProductShippingQuote(items, pincode);

  let delivery = t('mweb.productDetailPage.delivery');
  if (quote) {
    delivery =
      quote.total > 0
        ? t('mweb.productDetailPage.deliveryTo', {
            vars: { price: formatRupees(quote.total), pincode },
          })
        : t('mweb.productDetailPage.deliveryFreeTo', { vars: { pincode } });
  }
  const deliveryTerms = terms
    ? podShopDeliveryText(terms, { t, formatPrice: formatRupees })
    : '';
  const returns = returnDays
    ? t('mweb.productDetailPage.returnDays', { vars: { days: returnDays } })
    : t('mweb.productDetailPage.noReturn');
  const brandId = brand?.id;

  return (
    <YStack>
      <ProductFactRow
        testID="product-fact-delivery"
        icon="local-shipping"
        title={delivery}
        subtitle={
          deliveryTerms ||
          t(
            quote
              ? 'mweb.productDetailPage.sameAtCheckout'
              : 'mweb.productDetailPage.deliveryAtCheckout',
          )
        }
      >
        <FactLink
          testID="product-fact-change-address"
          label={t('mweb.productDetailPage.changeAddress')}
          onPress={() => navigation.navigate('AddressBook')}
        />
      </ProductFactRow>
      <ProductFactRow
        testID="product-fact-return"
        icon="replay"
        title={returns}
        subtitle={t('mweb.productDetailPage.readPolicy')}
      >
        <FactLink
          testID="product-fact-read-policy"
          label={t('mweb.productDetailPage.readPolicy')}
          onPress={() => navigation.navigate('Policy', { slug: REFUND_POLICY_SLUG })}
        />
      </ProductFactRow>
      {brand ? (
        <ProductFactRow
          testID="product-fact-seller"
          icon="storefront"
          title={t('mweb.productDetailPage.soldBy', { vars: { brand: brand.name } })}
          subtitle={t('mweb.productDetailPage.marketplace')}
        >
          {brandId ? (
            <FactLink
              testID="product-fact-about-brand"
              label={t('mweb.productDetailPage.aboutBrand', { vars: { brand: brand.name } })}
              onPress={() => onBrand(brandId)}
            />
          ) : (
            <Text fontSize={14} color="$color">
              {brand.name}
            </Text>
          )}
        </ProductFactRow>
      ) : null}
    </YStack>
  );
}
