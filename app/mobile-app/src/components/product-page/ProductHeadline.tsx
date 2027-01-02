import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import { formatRupees } from '@/utils/product-specs';

interface Props {
  brandName?: string | null;
  name: string;
  price: number;
  /** The MRP to strike through, or 0 for none. */
  mrp: number;
}

/** Brand over the name, then the price with its MRP struck through beside it.
 * RN twin of mWeb's ProductHeadline. */
export function ProductHeadline({ brandName, name, price, mrp }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack>
      {brandName ? (
        <Text
          testID="product-detail-brand-name"
          fontSize={11}
          letterSpacing={0.66}
          textTransform="uppercase"
          color="$muted"
        >
          {brandName}
        </Text>
      ) : null}
      <Text
        role="heading"
        testID="product-detail-name"
        marginTop={4}
        fontSize={22}
        fontWeight="700"
        lineHeight={28}
        color="$color"
      >
        {name}
      </Text>
      <XStack marginTop={6} gap={12} alignItems="baseline">
        <Text
          testID="product-detail-price"
          fontSize={24}
          fontWeight="700"
          lineHeight={30}
          color="$color"
        >
          {formatRupees(price)}
        </Text>
        {mrp > 0 ? (
          <Text
            testID="product-detail-mrp"
            fontSize={13}
            color="$muted"
            textDecorationLine="line-through"
          >
            {t('mweb.productDetailPage.mrp', { vars: { amount: formatRupees(mrp) } })}
          </Text>
        ) : null}
      </XStack>
    </YStack>
  );
}
