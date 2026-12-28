import { Text } from 'tamagui';
import { placeChargeTagKey, type PodPlaceCharge } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

/** Who pays a venue charge, in words. Nothing while the host has not said.
 * mWeb twin: components/pod-details/PlaceChargeTag. */
export function PlaceChargeTag({
  charge,
}: Readonly<{ charge: Pick<PodPlaceCharge, 'is_mandatory'> }>) {
  const { t } = useTranslation();
  const key = placeChargeTagKey(charge);
  if (!key) return null;
  return (
    <Text
      testID="place-charge-tag"
      fontSize={11.5}
      fontWeight="600"
      color={charge.is_mandatory ? '$color' : '$muted'}
    >
      {t(key)}
    </Text>
  );
}
