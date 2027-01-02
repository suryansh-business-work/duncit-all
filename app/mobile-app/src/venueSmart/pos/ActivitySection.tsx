import { useCallback } from 'react';
import { venuePosEventActor, venuePosEventTitle } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

import { money } from './money';
import { PosStates } from './PosStates';
import { VsPosEventsDocument } from './settingsQueries';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

/** The latest rows, as many as the web's Activity tab reads. */
const EVENT_LIMIT = 100;

/** POS settings › Activity: who did what at the counter, newest first. */
export function ActivitySection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const request = usePosRequest();
  const fetcher = useCallback(
    async () =>
      (await request(VsPosEventsDocument, { venue_id: venueId, limit: EVENT_LIMIT }))
        .venuePosEvents,
    [request, venueId],
  );
  const events = usePosLoad(fetcher, 'settingsActivity');
  return (
    <PosStates load={events} testID="pos-settings-activity">
      {(list) => (
        <SurfaceCard gap={12}>
          {list.length === 0 ? (
            <Text testID="pos-settings-no-activity" fontSize={15} color="$muted">
              {t('venueSmartPos.activity.none')}
            </Text>
          ) : null}
          {list.map((event) => (
            <XStack key={event.id} testID={`pos-activity-${event.id}`} gap={12}>
              <YStack
                width={8}
                height={8}
                marginTop={6}
                borderRadius={999}
                backgroundColor="$primary"
              />
              <YStack flex={1} gap={2}>
                <Text fontSize={15} fontWeight="600" color="$color">
                  {venuePosEventTitle(t, event, money)}
                </Text>
                <Text fontSize={13} color="$muted">
                  {`${venuePosEventActor(t, event)} · ${formatDateTime(event.created_at)}`}
                </Text>
              </YStack>
            </XStack>
          ))}
        </SurfaceCard>
      )}
    </PosStates>
  );
}
