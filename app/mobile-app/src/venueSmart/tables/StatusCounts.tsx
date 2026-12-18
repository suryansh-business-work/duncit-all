import { Text, XStack, YStack } from 'tamagui';
import { venueTableStatusCounts, venueTableStatusKey } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

import { STATUS_TONE, type FloorTable } from './tableModel';

/** How many of the shown tables are free, occupied, to clean and reserved, above the floor. */
export function StatusCounts({ tables }: Readonly<{ tables: readonly FloorTable[] }>) {
  const { t } = useTranslation();
  return (
    <XStack
      testID="tables-counts"
      role="group"
      aria-label={t('venueSmartFloor.tables.counts')}
      flexWrap="wrap"
      columnGap={16}
      rowGap={6}
    >
      {venueTableStatusCounts(tables).map(({ status, count }) => (
        <XStack key={status} testID={`tables-count-${status}`} alignItems="center" gap={6}>
          <YStack width={10} height={10} borderRadius={999} backgroundColor={STATUS_TONE[status]} />
          <Text fontSize={14} fontWeight="600" color="$color">
            {t('venueSmartFloor.tables.count', {
              vars: { status: t(venueTableStatusKey(status)), count },
            })}
          </Text>
        </XStack>
      ))}
    </XStack>
  );
}
