import { Text, XStack, YStack } from 'tamagui';
import { venueTableStatusKey } from '@duncit/utils';

import type { VenueTableStatus } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { STATUS_TONE } from './tableModel';

/** A table's status as a coloured dot and its word: free, occupied, needs cleaning, reserved. */
export function StatusBadge({
  status,
  testID,
}: Readonly<{ status: VenueTableStatus; testID: string }>) {
  const { t } = useTranslation();
  const tone = STATUS_TONE[status];
  return (
    <XStack testID={testID} alignItems="center" gap={6}>
      <YStack width={10} height={10} borderRadius={999} backgroundColor={tone} />
      <Text fontSize={14} fontWeight="600" color="$color">
        {t(venueTableStatusKey(status))}
      </Text>
    </XStack>
  );
}
