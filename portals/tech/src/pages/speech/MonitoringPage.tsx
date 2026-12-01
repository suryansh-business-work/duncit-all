import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { PageHeader, QueryGuard, StatCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { TEST_CONNECTION, WHISPER_HEALTH, WHISPER_METRICS, type MetricsView } from './queries';
import { healthText, useAction, type Translate } from './shared';

const POLL_MS = 15_000;

function cardsOf(metrics: MetricsView, t: Translate) {
  const percent = (value: number) => t('speech.percent', { vars: { value: Math.round(value) } });
  const gpu = metrics.gpus.map((row) => `${row.name} ${percent(row.utilization)}`).join(', ');
  const total = metrics.completed + metrics.failed;
  return [
    { label: t('speech.monitoring.cpu'), value: percent(metrics.cpu_percent), hint: t('speech.monitoring.cpuHint', { vars: { count: metrics.cpu_count } }) },
    { label: t('speech.monitoring.memory'), value: percent(metrics.memory_percent), hint: t('speech.monitoring.memoryHint', { vars: { mb: metrics.memory_available_mb } }) },
    { label: t('speech.monitoring.process'), value: t('speech.megabytes', { vars: { value: metrics.process_memory_mb } }), hint: '' },
    { label: t('speech.monitoring.disk'), value: percent(metrics.disk_percent), hint: t('speech.monitoring.diskHint', { vars: { mb: metrics.disk_free_mb } }) },
    { label: t('speech.monitoring.gpu'), value: gpu || t('speech.monitoring.gpuNone'), hint: '' },
    { label: t('speech.monitoring.speed'), value: metrics.real_time_factor ?? t('speech.unknown'), hint: t('speech.monitoring.speedHint') },
    { label: t('speech.monitoring.wait'), value: t('speech.seconds', { vars: { count: Math.round(metrics.average_queue_ms / 1000) } }), hint: '' },
    { label: t('speech.monitoring.errors'), value: percent(total > 0 ? (metrics.failed * 100) / total : 0), hint: t('speech.monitoring.errorsHint', { vars: { failed: metrics.failed, total } }) },
  ];
}

function Events({ metrics }: Readonly<{ metrics: MetricsView }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
          {t('speech.monitoring.events')}
        </Typography>
        {metrics.events.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('speech.monitoring.eventsNone')}
          </Typography>
        ) : (
          <List dense>
            {metrics.events.map((event) => (
              <ListItem key={`${event.at}-${event.reason}`} disableGutters>
                <ListItemText primary={event.reason === 'CPU' ? t('speech.monitoring.eventCpu') : t('speech.monitoring.eventMemory')} secondary={formatDateTime(event.at)} />
              </ListItem>
            ))}
          </List>
        )}
      </CardContent>
    </Card>
  );
}

function deferredText(reason: string, t: Translate): string {
  if (!reason) return '';
  return reason === 'CPU' ? t('speech.monitoring.deferredCpu') : t('speech.monitoring.deferredMemory');
}

/** Tech › Speech Intelligence › Monitoring. */
export default function SpeechMonitoringPage() {
  const { t } = useTranslation();
  const health = useQuery(WHISPER_HEALTH, { fetchPolicy: 'cache-and-network', pollInterval: POLL_MS });
  const { data, loading, error } = useQuery(WHISPER_METRICS, { fetchPolicy: 'cache-and-network', pollInterval: POLL_MS });
  const [test] = useMutation(TEST_CONNECTION);
  const { run, pending } = useAction();
  const metrics = data?.whisperMetrics;
  const view = health.data?.whisperHealth;
  const deferred = metrics ? deferredText(metrics.deferred, t) : '';

  const testNow = () =>
    run(
      'test',
      async () => {
        const result = (await test()).data?.whisperTestConnection;
        if (!result) return;
        if (result.ok) notifySuccess(t('speech.monitoring.connectionOk', { vars: { message: result.message, ms: result.latency_ms ?? 0 } }));
        else notifyError(result.message);
      },
      ''
    );

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={t('speech.monitoring.title')}
        subtitle={t('speech.monitoring.subtitle')}
        actions={
          <DuncitButton variant="outlined" loading={pending === 'test'} onClick={testNow}>
            {t('speech.monitoring.connection')}
          </DuncitButton>
        }
      />
      {view ? (
        <Alert severity={view.problem ? 'warning' : 'success'}>
          {healthText(view, t)} {view.problem ? '' : t('speech.monitoring.uptime', { vars: { hours: Math.floor(view.uptime_seconds / 3600) } })}
        </Alert>
      ) : null}
      {deferred ? <Alert severity="warning">{deferred}</Alert> : null}
      <QueryGuard loading={loading && !metrics} error={metrics ? undefined : error} errorText={parseApiError(error)}>
        {metrics ? (
          <Stack spacing={2.5}>
            <Grid container spacing={2}>
              {cardsOf(metrics, t).map((card) => (
                <Grid key={card.label} size={{ xs: 12, sm: 6, lg: 3 }}>
                  <StatCard label={card.label} value={card.value} hint={card.hint} />
                </Grid>
              ))}
            </Grid>
            <Events metrics={metrics} />
          </Stack>
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
