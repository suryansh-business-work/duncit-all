import { Text, XStack, YStack } from 'tamagui';
import { formatCount } from '@duncit/utils';

import type { HostEventRequestCounts } from '@/hooks/useHostEventRequests';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Every status's count and the total — the Partner app's EventRequestCountTiles,
 * from one aliased read so they always reconcile. A failed read says so.
 */
export function HostEventRequestCountTiles({
  counts,
  failed,
}: Readonly<{ counts: HostEventRequestCounts | null; failed: boolean }>) {
  const { t } = useTranslation();
  if (failed) {
    return (
      <Text role="alert" testID="host-event-requests-counts-failed" fontSize={13} color="$warning">
        {t('publicPage.eventRequests.countsFailed')}
      </Text>
    );
  }
  const tiles = [
    { id: 'total', label: t('publicPage.eventRequests.total'), value: counts?.total },
    { id: 'open', label: t('publicPage.eventRequests.statusOpen'), value: counts?.open },
    {
      id: 'accepted',
      label: t('publicPage.eventRequests.statusAccepted'),
      value: counts?.accepted,
    },
    {
      id: 'countered',
      label: t('publicPage.eventRequests.statusCountered'),
      value: counts?.countered,
    },
    {
      id: 'rejected',
      label: t('publicPage.eventRequests.statusRejected'),
      value: counts?.rejected,
    },
    {
      id: 'fulfilled',
      label: t('publicPage.eventRequests.statusFulfilled'),
      value: counts?.fulfilled,
    },
    {
      id: 'dismissed',
      label: t('publicPage.eventRequests.statusDismissed'),
      value: counts?.dismissed,
    },
  ];
  return (
    <XStack flexWrap="wrap" gap={8} role="list">
      {tiles.map((tile) => (
        <YStack
          key={tile.id}
          role="listitem"
          testID={`host-event-requests-tile-${tile.id}`}
          paddingHorizontal={14}
          paddingVertical={8}
          borderRadius={999}
          backgroundColor={tile.id === 'total' ? '$primary' : '$soft'}
        >
          <Text
            fontSize={13}
            fontWeight="700"
            color={tile.id === 'total' ? '$onPrimary' : '$color'}
          >
            {`${tile.label} ${formatCount(tile.value ?? 0)}`}
          </Text>
        </YStack>
      ))}
    </XStack>
  );
}
