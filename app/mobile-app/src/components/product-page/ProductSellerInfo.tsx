import { Text, XStack, YStack } from 'tamagui';
import { podShopDeliveryText, podShopDisclosureRows, type PodShopTermsView } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { formatRupees } from '@/utils/product-specs';

interface Props {
  terms?: PodShopTermsView | null;
  /** Where no delivery row is drawn above (the pod's product sheet). */
  withDelivery?: boolean;
}

/** Who sells it, where it is from and who answers a complaint. Only what is on
 * record. RN twin of mWeb's ProductSellerInfo. */
export function ProductSellerInfo({ terms, withDelivery = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const rows = podShopDisclosureRows(terms, { t });
  const delivery =
    withDelivery && terms ? podShopDeliveryText(terms, { t, formatPrice: formatRupees }) : '';
  if (rows.length === 0 && !delivery) return null;

  return (
    <SurfaceCard gap={12} testID="product-seller-info">
      {delivery ? (
        <Text testID="product-seller-delivery" fontSize={14} color="$color">
          {delivery}
        </Text>
      ) : null}
      {rows.length > 0 ? (
        <YStack>
          <Text role="heading" fontSize={14} fontWeight="700" color="$color" paddingBottom={4}>
            {t('mweb.podShopTerms.sellerTitle')}
          </Text>
          {rows.map((row) => (
            <XStack
              key={row.key}
              testID={`product-seller-${row.key}`}
              justifyContent="space-between"
              gap={16}
              paddingVertical={10}
              borderTopWidth={1}
              borderColor="$borderColor"
            >
              <Text fontSize={13} color="$muted">
                {row.label}
              </Text>
              <Text flex={1} fontSize={13} color="$color" fontWeight="600" textAlign="right">
                {row.value}
              </Text>
            </XStack>
          ))}
        </YStack>
      ) : null}
    </SurfaceCard>
  );
}
