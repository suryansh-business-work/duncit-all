import { Text, YStack } from 'tamagui';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { SurfaceCard } from '@/components/SurfaceCard';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { StaffTaskRow } from './StaffTaskRow';
import { useReloadOnReturn } from './useFloorQuery';
import { useStaffTasks } from './useStaffTasks';

/**
 * "Guests calling" at the top of the Tables tab: the open and taken staff
 * tasks, newest first, each with Accept and Done. Nothing at all while there
 * are none, while it loads or while the feature is off.
 */
export function StaffTasksSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const tasks = useStaffTasks(venueId);
  useReloadOnReturn(tasks.reload);
  if (tasks.problem === 'failed') {
    return (
      <LoadErrorNotice
        testID="staff-tasks-failed"
        message={t('venueSmartFloor.tasks.loadFailed')}
        retryLabel={t('venueSmartFloor.retry')}
        onRetry={() => fireAndForget(tasks.reload())}
      />
    );
  }
  const list = tasks.data ?? [];
  if (tasks.problem === 'off' || list.length === 0) return null;
  return (
    <SurfaceCard testID="staff-tasks" gap={4}>
      <Text role="heading" fontSize={18} fontWeight="700" color="$color">
        {t('venueSmartFloor.tasks.heading')}
      </Text>
      {tasks.actionError ? (
        <Text role="alert" testID="staff-tasks-error" fontSize={13} color="$danger">
          {tasks.actionError}
        </Text>
      ) : null}
      <YStack>
        {list.map((task) => (
          <StaffTaskRow
            key={task.id}
            task={task}
            busy={tasks.busy}
            onSettle={(id, done) => fireAndForget(tasks.settle(id, done))}
          />
        ))}
      </YStack>
    </SurfaceCard>
  );
}
