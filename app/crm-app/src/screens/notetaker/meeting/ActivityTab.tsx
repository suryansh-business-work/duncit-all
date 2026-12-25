import { Text, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';

import { StateView } from '@/components/StateView';
import type { MeetingDetail } from '@/features/notetaker/types';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';

/** The portal's words for each event (literal keys, so the localization gate sees them). */
const ACTION: Record<string, (t: Translate) => string> = {
  SCHEDULED: (t) => t('notetaker.activity.action.SCHEDULED'),
  CONSENT: (t) => t('notetaker.activity.action.CONSENT'),
  JOIN: (t) => t('notetaker.activity.action.JOIN'),
  ADMITTED: (t) => t('notetaker.activity.action.ADMITTED'),
  LEFT: (t) => t('notetaker.activity.action.LEFT'),
  STOPPED: (t) => t('notetaker.activity.action.STOPPED'),
  FAILED: (t) => t('notetaker.activity.action.FAILED'),
  RETRIED: (t) => t('notetaker.activity.action.RETRIED'),
  NOTES_EDITED: (t) => t('notetaker.activity.action.NOTES_EDITED'),
  REVIEWED: (t) => t('notetaker.activity.action.REVIEWED'),
  SAVED_TO_CRM: (t) => t('notetaker.activity.action.SAVED_TO_CRM'),
  CANCELLED: (t) => t('notetaker.activity.action.CANCELLED'),
  DELIVERED: (t) => t('notetaker.activity.action.DELIVERED'),
  DELIVERY_FAILED: (t) => t('notetaker.activity.action.DELIVERY_FAILED'),
  DELIVERY_RETRIED: (t) => t('notetaker.activity.action.DELIVERY_RETRIED'),
  DELIVERY_CANCELLED: (t) => t('notetaker.activity.action.DELIVERY_CANCELLED'),
  SHARED: (t) => t('notetaker.activity.action.SHARED'),
  ALERTED: (t) => t('notetaker.activity.action.ALERTED'),
  CALENDAR_UPDATED: (t) => t('notetaker.activity.action.CALENDAR_UPDATED'),
  CALENDAR_CANCELLED: (t) => t('notetaker.activity.action.CALENDAR_CANCELLED'),
  RECORDING_PLAYED: (t) => t('notetaker.activity.action.RECORDING_PLAYED'),
  RECORDING_DOWNLOADED: (t) => t('notetaker.activity.action.RECORDING_DOWNLOADED'),
};

/** An event the app has no words for yet shows the server's own name for it. */
export const activityLabel = (action: string, t: Translate) => ACTION[action]?.(t) ?? action;

/** The Activity tab: what happened to the meeting, by whom and when, in order. */
export function ActivityTab({ events }: Readonly<{ events: MeetingDetail['events'] }>) {
  const { t } = useTranslation();
  if (events.length === 0) return <StateView inline empty={t('notetaker.activity.empty')} />;
  return (
    <YStack gap="$3" testID="activity-tab">
      {events.map((event, index) => (
        <YStack key={`${event.at}-${index}`} gap="$0.5">
          <Text fontWeight="700">{activityLabel(event.action, t)}</Text>
          <Text color="$muted" fontSize="$2">
            {[formatDateTime(new Date(event.at)), event.by].filter(Boolean).join(' · ')}
          </Text>
          {event.note ? <Text>{event.note}</Text> : null}
        </YStack>
      ))}
    </YStack>
  );
}
