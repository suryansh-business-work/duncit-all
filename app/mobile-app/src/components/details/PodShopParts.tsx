import { Text, XStack, YStack } from 'tamagui';

import { SectionHeader } from '@/components/SectionHeader';
import { useTranslation } from '@/hooks/useTranslation';

/** Footer caption: neutral when nothing is picked, else the count of picks. */
function productCountLabel(count: number): string {
  if (count === 0) return 'Selected product total';
  return `${count} product${count === 1 ? '' : 's'} selected`;
}

/** The standalone shop's title and its open/closed chip — no chip once the pod is over. */
export function PodShopHeader({
  isExpired,
  open,
  comingSoon,
}: Readonly<{ isExpired: boolean; open: boolean; comingSoon: boolean }>) {
  const { t } = useTranslation();
  const status = open ? 'Available' : 'Closed';
  return (
    <XStack alignItems="center" justifyContent="space-between" gap={12}>
      <YStack flex={1}>
        <SectionHeader
          title={t(isExpired ? 'mweb.podDetails.whatWasOnOffer' : 'mweb.shop.title')}
        />
      </YStack>
      {isExpired ? null : (
        <XStack
          paddingHorizontal={10}
          paddingVertical={5}
          borderRadius={999}
          backgroundColor="$soft"
        >
          <Text testID="pod-shop-status" fontSize={12} fontWeight="600" color="$color">
            {comingSoon ? t('mweb.shop.comingSoon') : status}
          </Text>
        </XStack>
      )}
    </XStack>
  );
}

interface PodShopFooterProps {
  readOnly: boolean;
  selectedCount: number;
  total: number;
}

/** Under the products: a closed note when read-only, else the running selected total. */
export function PodShopFooter({ readOnly, selectedCount, total }: Readonly<PodShopFooterProps>) {
  const { t } = useTranslation();
  if (readOnly) {
    return (
      <Text testID="pod-shop-closed-note" fontSize={12.5} color="$muted">
        {t('mweb.podDetails.shopClosed')}
      </Text>
    );
  }
  return (
    <XStack justifyContent="space-between" alignItems="center" testID="pod-shop-total">
      <Text fontSize={12} color="$muted">
        {productCountLabel(selectedCount)}
      </Text>
      <Text fontSize={15} fontWeight="700" color="$color">
        ₹{total}
      </Text>
    </XStack>
  );
}
