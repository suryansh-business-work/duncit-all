import { Text, XStack, YStack } from 'tamagui';
import { venueTableStatusKey } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { TimelineDot } from '@/components/TimelineDot';
import { VenueTableHistoryKind } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

import type { TableDetail } from './useTableDetail';

type HistoryEntry = TableDetail['history'][number];

/** What one line says: "Set to Occupied" for a status change, else the kind's own words. */
function useEntryText() {
  const { t } = useTranslation();
  return (entry: HistoryEntry) =>
    entry.kind === VenueTableHistoryKind.StatusChanged && entry.to_status
      ? t('venueSmartFloor.history.setTo', {
          vars: { status: t(venueTableStatusKey(entry.to_status)) },
        })
      : t(`venueSmartFloor.history.${entry.kind}`);
}

/** The table's recent history, newest first, as the server sends it. */
export function TableHistory({ history }: Readonly<{ history: TableDetail['history'] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const text = useEntryText();
  return (
    <SurfaceCard gap={12} testID="table-history">
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmartFloor.history.heading')}
      </Text>
      {history.length === 0 ? (
        <Text testID="table-history-empty" fontSize={14} color="$muted">
          {t('venueSmartFloor.history.empty')}
        </Text>
      ) : (
        history.map((entry, index) => (
          <XStack key={`${entry.at}-${index}`} testID={`table-history-${index}`} gap={12}>
            <TimelineDot testID={`table-history-dot-${index}`} />
            <YStack flex={1} gap={2}>
              <Text fontSize={14} fontWeight="600" color="$color">
                {text(entry)}
              </Text>
              <Text fontSize={12} color="$muted">
                {t('venueSmartFloor.history.by', {
                  vars: { who: entry.actor_label, when: formatDateTime(entry.at) },
                })}
              </Text>
            </YStack>
          </XStack>
        ))
      )}
    </SurfaceCard>
  );
}
