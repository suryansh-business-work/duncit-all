import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import CleaningServicesOutlinedIcon from '@mui/icons-material/CleaningServicesOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { newestVenueStaffTasksFirst } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import LoadState from '../common/LoadState';
import { useReread } from '../common/host';
import { iconDiscSx, onPhone, softGround, useIsPhone } from '../common/phone';
import { useSmartAction } from '../common/useSmartAction';
import CompletedTasks from './CompletedTasks';
import { WEB_ACCEPT_TASK, WEB_COMPLETE_TASK, WEB_STAFF_TASKS } from './tables.documents';
import type { StaffTask } from './tables.documents';

interface RowProps {
  task: StaffTask;
  /** The task whose Accept or Done is with the server, if any. */
  busy: string | null;
  onSettle: (id: string, done: boolean) => void;
}

/** One guest call or cleaning job: the table, what it needs, Accept (until taken) and Done. */
function TaskRow({ task, busy, onSettle }: Readonly<RowProps>) {
  const { t } = useFloorCopy();
  const { formatTime } = useDateFormat({ timeZoneAware: true });
  const open = task.status === 'OPEN';
  const Icon = task.kind === 'SERVICE_CALL' ? NotificationsActiveOutlinedIcon : CleaningServicesOutlinedIcon;
  const vars = { vars: { table: task.table_label } };
  const detail = open ? formatTime(task.created_at) : t('venueSmartFloor.tasks.takenBy', { vars: { name: task.accepted_by } });
  const kind = t(`venueSmartFloor.tasks.${task.kind}`);
  // The app names the call first on a phone, then the table it is at.
  const isPhone = useIsPhone();
  const title = isPhone ? kind : task.table_label;
  const line = `${isPhone ? task.table_label : kind} · ${detail}`;
  return (
    <Stack
      direction="row"
      spacing={1.5}
      useFlexGap
      sx={[{ alignItems: 'center', py: 1 }, onPhone({ flexWrap: 'wrap', py: 2, borderTop: 1, borderColor: 'divider' })]}
      data-testid={`staff-task-${task.id}`}
    >
      <Icon color="primary" aria-hidden sx={iconDiscSx} />
      <Stack sx={{ flex: 1 }}>
        <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {line}
        </Typography>
      </Stack>
      <Stack direction="row" spacing={1.5} sx={onPhone({ width: '100%', justifyContent: 'flex-end' })}>
        {open ? (
          <DuncitButton
            variant="outlined"
            size="small"
            disabled={busy !== null}
            aria-label={t('venueSmartFloor.tasks.acceptLabel', vars)}
            onClick={() => onSettle(task.id, false)}
            data-testid={`staff-task-accept-${task.id}`}
          >
            {t('venueSmartFloor.tasks.accept')}
          </DuncitButton>
        ) : null}
        <DuncitButton
          variant="contained"
          size="small"
          disabled={busy !== null}
          aria-label={t('venueSmartFloor.tasks.doneLabel', vars)}
          sx={onPhone({ bgcolor: softGround, color: 'text.primary', boxShadow: 'none', '&:hover': { bgcolor: softGround } })}
          onClick={() => onSettle(task.id, true)}
          data-testid={`staff-task-done-${task.id}`}
        >
          {t('venueSmartFloor.tasks.done')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}

/**
 * Guests calling and tables to clear, newest first, while Staff tasks is on
 * (nothing when there are none), and the finished ones behind Show completed.
 */
export default function StaffTasks({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { data, error, refetch } = useQuery(WEB_STAFF_TASKS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const [accept] = useMutation(WEB_ACCEPT_TASK);
  const [complete] = useMutation(WEB_COMPLETE_TASK);
  const action = useSmartAction(t, 'venueSmartFloor.tasks.failed', 'staffTask');
  const [busy, setBusy] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const tasks = newestVenueStaffTasksFirst(data?.venueStaffTasks.tasks ?? []);
  const settle = async (id: string, done: boolean) => {
    setBusy(id);
    const sent = await action.run<unknown>(() => (done ? complete({ variables: { id } }) : accept({ variables: { id } })));
    setBusy(null);
    if (sent) reread(refetch, 'reloadStaffTasks')();
  };
  return (
    <Stack spacing={1}>
      {data && tasks.length === 0 ? null : (
        <Card variant="outlined" data-testid="staff-tasks">
          <CardContent>
            <Typography variant="h6" component="h2">
              {t('venueSmartFloor.tasks.heading')}
            </Typography>
            <LoadState loading={!data} error={data ? null : error} failedKey="venueSmartFloor.tasks.loadFailed" onRetry={reread(refetch, 'staffTasks')} testId="staff-tasks">
              {tasks.map((task) => (
                <TaskRow key={task.id} task={task} busy={busy} onSettle={settle} />
              ))}
            </LoadState>
            {action.error ? (
              <Alert severity="error" role="alert" data-testid="staff-tasks-failed">
                {action.error}
              </Alert>
            ) : null}
          </CardContent>
        </Card>
      )}
      {data ? (
        <DuncitButton size="small" aria-expanded={showDone} onClick={() => setShowDone((shown) => !shown)} sx={[{ alignSelf: 'flex-start' }, onPhone({ alignSelf: 'center' })]} data-testid="staff-tasks-completed-toggle">
          {t(`venueSmartFloor.tasks.${showDone ? 'completedHide' : 'completedShow'}`)}
        </DuncitButton>
      ) : null}
      {/* A finished task leaves the open list, so the finished ones are read again. */}
      {showDone ? <CompletedTasks key={tasks.map((task) => task.id).join()} venueId={venueId} /> : null}
    </Stack>
  );
}
