import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { CompletedTasks } from './CompletedTasks';
import { StaffTaskRow } from './StaffTaskRow';
import type { StaffTask } from './tableModel';
import { useReloadOnReturn } from './useFloorQuery';
import { useStaffTasks } from './useStaffTasks';

interface OpenTasksProps {
  list: readonly StaffTask[];
  tasks: Pick<ReturnType<typeof useStaffTasks>, 'actionError' | 'busy' | 'settle'>;
}

/** "Guests calling": the open and taken tasks, each with Accept and Done. */
function OpenTasks({ list, tasks }: Readonly<OpenTasksProps>) {
  const { t } = useTranslation();
  if (list.length === 0) return null;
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

/**
 * The staff's tasks at the top of the Tables tab: the open and taken ones,
 * newest first (nothing while there are none), and the finished ones behind
 * Show completed. Nothing at all while it loads or while the feature is off.
 */
export function StaffTasksSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const [showDone, setShowDone] = useState(false);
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
  if (tasks.problem === 'off' || !tasks.data) return null;
  return (
    <YStack gap={8}>
      <OpenTasks list={tasks.data} tasks={tasks} />
      <DuncitButton
        testID="staff-tasks-completed-toggle"
        label={t(`venueSmartFloor.tasks.${showDone ? 'completedHide' : 'completedShow'}`)}
        variant="ghost"
        size="sm"
        onPress={() => setShowDone((shown) => !shown)}
      />
      {showDone ? (
        // A finished task leaves the open list, so the finished ones are read again.
        <CompletedTasks key={tasks.data.map((task) => task.id).join()} venueId={venueId} />
      ) : null}
    </YStack>
  );
}
