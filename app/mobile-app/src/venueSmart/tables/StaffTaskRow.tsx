import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { VenueStaffTaskKind, VenueStaffTaskStatus } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { IconDisc } from '@/studio/components/IconDisc';

import type { StaffTask } from './tableModel';

interface Props {
  task: StaffTask;
  /** The task whose Accept or Done is with the server, if any. */
  busy: string | null;
  onSettle: (id: string, done: boolean) => void;
}

/** One guest call or cleaning job: the table, what it needs, Accept (until taken) and Done. */
export function StaffTaskRow({ task, busy, onSettle }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const open = task.status === VenueStaffTaskStatus.Open;
  const icon =
    task.kind === VenueStaffTaskKind.ServiceCall ? 'notifications-active' : 'cleaning-services';
  const vars = { vars: { table: task.table_label } };
  const detail = open
    ? formatTime(task.created_at)
    : t('venueSmartFloor.tasks.takenBy', { vars: { name: task.accepted_by } });
  return (
    <YStack
      testID={`staff-task-${task.id}`}
      gap={8}
      paddingVertical={12}
      borderTopWidth={1}
      borderColor="$borderColor"
    >
      <XStack alignItems="center" gap={12}>
        <IconDisc name={icon} />
        <YStack flex={1} gap={2}>
          <Text fontSize={16} fontWeight="700" color="$color">
            {t(`venueSmartFloor.tasks.${task.kind}`)}
          </Text>
          <Text fontSize={13} color="$muted">
            {task.table_label} · {detail}
          </Text>
        </YStack>
      </XStack>
      <XStack justifyContent="flex-end" gap={12}>
        {open ? (
          <DuncitButton
            testID={`staff-task-accept-${task.id}`}
            label={t('venueSmartFloor.tasks.accept')}
            accessibilityLabel={t('venueSmartFloor.tasks.acceptLabel', vars)}
            variant="outline"
            size="sm"
            disabled={busy !== null}
            onPress={() => onSettle(task.id, false)}
          />
        ) : null}
        <DuncitButton
          testID={`staff-task-done-${task.id}`}
          label={t('venueSmartFloor.tasks.done')}
          accessibilityLabel={t('venueSmartFloor.tasks.doneLabel', vars)}
          variant="soft"
          tone="neutral"
          size="sm"
          loading={busy === task.id}
          disabled={busy !== null && busy !== task.id}
          onPress={() => onSettle(task.id, true)}
        />
      </XStack>
    </YStack>
  );
}
