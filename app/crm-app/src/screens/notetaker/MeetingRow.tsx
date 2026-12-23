import { Text, XStack, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';

import { MOBILE } from '@/constants/design';
import { durationText } from '@/features/notetaker/meetingRules';
import type { MeetingRowData } from '@/features/notetaker/types';
import { useTranslation } from '@/hooks/useTranslation';
import { MeetingStatusChip } from './MeetingStatusChip';

interface Props {
  row: MeetingRowData;
  onOpen: () => void;
}

/** When a row says the meeting is: its scheduled time, else when it was sent. */
const whenOf = (row: MeetingRowData) =>
  formatDateTime(new Date(row.scheduled_at ?? row.created_at));

/** One meeting in a list: title, status, when, how long, the lead it is about and who sent the bot. */
export function MeetingRow({ row, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const facts = [whenOf(row), durationText(row.duration_seconds), row.owner_name || null].filter(
    Boolean,
  );
  return (
    <YStack
      role="button"
      aria-label={row.title}
      onPress={onOpen}
      backgroundColor="$surface"
      borderRadius="$4"
      borderWidth={1}
      borderColor="$borderColor"
      padding="$3"
      gap="$1.5"
      minHeight={MOBILE.touch}
      testID={`meeting-row-${row.id}`}
    >
      <XStack alignItems="center" gap="$2">
        <Text flex={1} fontWeight="700" numberOfLines={1}>
          {row.title}
        </Text>
        <MeetingStatusChip status={row.status} testID={`meeting-status-${row.id}`} />
      </XStack>
      <Text color="$muted" fontSize="$2">
        {facts.join(' · ')}
      </Text>
      {row.link?.label ? (
        <Text fontSize="$2" numberOfLines={1}>
          {t('notetaker.schedule.about', { vars: { label: row.link.label } })}
        </Text>
      ) : null}
      {row.status === 'FAILED' && row.failure_reason ? (
        <Text color="$danger" fontSize="$2" numberOfLines={2}>
          {row.failure_reason}
        </Text>
      ) : null}
    </YStack>
  );
}
