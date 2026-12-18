import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { VenueStaffTaskKind, VenueStaffTaskStatus } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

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
  const { accent } = useThemeColors();
  const open = task.status === VenueStaffTaskStatus.Open;
  const icon =
    task.kind === VenueStaffTaskKind.ServiceCall ? 'notifications-active' : 'cleaning-services';
  const vars = { vars: { table: task.table_label } };
  const detail = open
    ? formatTime(task.created_at)
    : t('venueSmartFloor.tasks.takenBy', { vars: { name: task.accepted_by } });
  return (
    <XStack testID={`staff-task-${task.id}`} alignItems="center" gap={12} paddingVertical={10}>
      <MaterialIcons name={icon} size={24} color={accent} />
      <YStack flex={1} gap={2}>
        <Text fontSize={16} fontWeight="700" color="$color">
          {task.table_label}
        </Text>
        <Text fontSize={13} color="$muted">
          {t(`venueSmartFloor.tasks.${task.kind}`)} · {detail}
        </Text>
      </YStack>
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
        size="sm"
        loading={busy === task.id}
        disabled={busy !== null && busy !== task.id}
        onPress={() => onSettle(task.id, true)}
      />
    </XStack>
  );
}
