import { useCallback } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { VENUE_COMPLETED_TASKS_SHOWN } from '@duncit/utils';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VenueSmartCompletedTasksQuery } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { FloorLoading } from './FloorLoading';
import { VenueSmartCompletedTasksDocument } from './queries';
import { useFloorQuery } from './useFloorQuery';

type DoneTask = VenueSmartCompletedTasksQuery['venueStaffTasks']['tasks'][number];

/** One finished task: the table, what it needed, who did it and when. */
function DoneRow({ task }: Readonly<{ task: DoneTask }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (
    <XStack testID={`staff-task-completed-${task.id}`} gap={12} paddingVertical={8}>
      <YStack flex={1} gap={2}>
        <Text fontSize={15} fontWeight="600" color="$color">
          {task.table_label} · {t(`venueSmartFloor.tasks.${task.kind}`)}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('venueSmartFloor.tasks.completedBy', {
            vars: { name: task.done_by, when: formatDateTime(task.done_at) },
          })}
        </Text>
      </YStack>
    </XStack>
  );
}

/** The tasks staff finished, newest first. Read when the owner opens it. */
export function CompletedTasks({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const fetcher = useCallback(async (): Promise<DoneTask[]> => {
    const data = await graphqlRequest(
      VenueSmartCompletedTasksDocument,
      { venue_id: venueId },
      { auth: true },
    );
    return data.venueStaffTasks.tasks.slice(0, VENUE_COMPLETED_TASKS_SHOWN);
  }, [venueId]);
  const done = useFloorQuery(fetcher, 'loadCompletedTasks');
  if (done.problem) {
    return (
      <LoadErrorNotice
        testID="staff-tasks-completed-failed"
        message={t('venueSmartFloor.tasks.completedFailed')}
        retryLabel={t('venueSmartFloor.retry')}
        onRetry={() => fireAndForget(done.reload())}
      />
    );
  }
  if (!done.data) return <FloorLoading testID="staff-tasks-completed-loading" />;
  return (
    <SurfaceCard testID="staff-tasks-completed" gap={4}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmartFloor.tasks.completedHeading')}
      </Text>
      {done.data.length === 0 ? (
        <Text testID="staff-tasks-completed-empty" fontSize={14} color="$muted">
          {t('venueSmartFloor.tasks.completedEmpty')}
        </Text>
      ) : (
        done.data.map((task) => <DoneRow key={task.id} task={task} />)
      )}
    </SurfaceCard>
  );
}
