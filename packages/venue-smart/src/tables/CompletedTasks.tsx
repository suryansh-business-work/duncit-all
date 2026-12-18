import { useQuery } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { VENUE_COMPLETED_TASKS_SHOWN } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useReread } from '../common/host';
import LoadState from '../common/LoadState';
import { WEB_COMPLETED_TASKS, type CompletedTask } from './tables.documents';

/** One finished task: the table, what it needed, who did it and when. */
function DoneRow({ task }: Readonly<{ task: CompletedTask }>) {
  const { t } = useFloorCopy();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  return (
    <Stack component="li" sx={{ py: 1 }} data-testid={`staff-task-completed-${task.id}`}>
      <Typography sx={{ fontWeight: 600 }}>
        {task.table_label} · {t(`venueSmartFloor.tasks.${task.kind}`)}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('venueSmartFloor.tasks.completedBy', { vars: { name: task.done_by, when: formatDateTime(task.done_at) } })}
      </Typography>
    </Stack>
  );
}

/** The tasks staff finished, newest first. Read when the owner opens it. */
export default function CompletedTasks({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { data, error, refetch } = useQuery(WEB_COMPLETED_TASKS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const tasks = data?.venueStaffTasks.tasks.slice(0, VENUE_COMPLETED_TASKS_SHOWN);
  return (
    <Card variant="outlined" data-testid="staff-tasks-completed">
      <CardContent>
        <Typography variant="h6" component="h2">
          {t('venueSmartFloor.tasks.completedHeading')}
        </Typography>
        <LoadState
          loading={!tasks}
          error={tasks ? null : error}
          failedKey="venueSmartFloor.tasks.completedFailed"
          onRetry={reread(refetch, 'completedTasks')}
          testId="staff-tasks-completed"
        >
          {tasks?.length ? (
            <Stack component="ol" sx={{ listStyle: 'none', p: 0, m: 0 }}>
              {tasks.map((task) => (
                <DoneRow key={task.id} task={task} />
              ))}
            </Stack>
          ) : (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="staff-tasks-completed-empty">
              {t('venueSmartFloor.tasks.completedEmpty')}
            </Typography>
          )}
        </LoadState>
      </CardContent>
    </Card>
  );
}
