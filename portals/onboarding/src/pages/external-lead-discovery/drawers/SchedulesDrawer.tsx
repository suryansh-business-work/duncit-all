import { Alert, Card, CardContent, Link, Stack, Typography } from '@mui/material';
import { useMutation, useQuery } from '@apollo/client/react';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { attempt, useStrategicTranslation } from '@duncit/strategic-network';
import { DetailsDrawer, EmptyState, QueryGuard } from '@duncit/ui';
import { DELETE_STRATEGIC_SCHEDULE, STRATEGIC_SCHEDULES, type ScheduleRow } from '../queries';

interface Props {
  onClose: () => void;
  onOpen: (anchorId: string) => void;
}

/** Every research that repeats by itself, when it runs next and why the last one failed. */
export default function SchedulesDrawer({ onClose, onOpen }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const { formatDate } = useDateFormat();
  const confirm = useConfirm();
  const { data, loading, error, refetch } = useQuery<{ strategicSchedules: ScheduleRow[] }>(STRATEGIC_SCHEDULES, { fetchPolicy: 'network-only' });
  const [remove] = useMutation(DELETE_STRATEGIC_SCHEDULE);
  const schedules = data?.strategicSchedules ?? [];

  const stop = async (id: string) => {
    const sure = await confirm({
      title: t('strategic.schedules.stopTitle'),
      message: t('strategic.schedules.stopBody'),
      confirmLabel: t('strategic.schedules.stop'),
      cancelLabel: t('strategic.cancel'),
      destructive: true,
    });
    if (!sure) return;
    await attempt(async () => {
      await remove({ variables: { id } });
      notifySuccess(t('strategic.schedules.stopped'));
      await refetch();
    });
  };

  return (
    <DetailsDrawer open title={t('strategic.schedules.title')} closeLabel={t('strategic.close')} onClose={onClose}>
      <QueryGuard loading={loading && !data} error={data ? undefined : error}>
        {schedules.length === 0 ? <EmptyState compact title={t('strategic.schedules.empty')} /> : null}
        <Stack component="ul" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {schedules.map((row) => (
            <Card key={row.id} component="li" variant="outlined" data-testid={`schedule-${row.id}`}>
              <CardContent>
                <Link component="button" type="button" variant="subtitle2" onClick={() => onOpen(row.anchor_id)}>
                  {row.anchor_name}
                </Link>
                <Typography variant="body2">{t('strategic.schedules.every', { vars: { days: row.every_days, date: formatDate(row.next_run_at) } })}</Typography>
                {row.last_error ? <Alert severity="warning">{t('strategic.schedules.lastError', { vars: { reason: row.last_error } })}</Alert> : null}
                <DuncitButton size="small" color="error" onClick={() => stop(row.id)} data-testid={`schedule-stop-${row.id}`}>
                  {t('strategic.schedules.stop')}
                </DuncitButton>
              </CardContent>
            </Card>
          ))}
        </Stack>
      </QueryGuard>
    </DetailsDrawer>
  );
}
