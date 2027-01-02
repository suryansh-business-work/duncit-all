import { Text, XStack, YStack } from 'tamagui';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

/** Today's date in the business zone, and Live: the desk shows the venue as it is now, and says so. */
export function DeskHeader() {
  const { t } = useTranslation();
  const { formatDate, now } = useDateFormat();
  return (
    <XStack testID="live-desk-header" alignItems="center" justifyContent="space-between" gap={12}>
      <Text fontSize={15} color="$muted">
        {formatDate(now())}
      </Text>
      <XStack alignItems="center" gap={8}>
        <YStack width={10} height={10} borderRadius={999} backgroundColor="$success" />
        <Text fontSize={14} fontWeight="700" color="$color">
          {t('venueSmartWebFloor.liveDesk.live')}
        </Text>
      </XStack>
    </XStack>
  );
}
