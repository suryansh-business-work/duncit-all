import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { PageHeader, QueryGuard, StatCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { SPEECH_USAGE, WHISPER_HEALTH, type HealthView, type UsageView } from './queries';
import { healthText, providerLabel } from './shared';

const DAYS = 30;

function Cards({ health, usage }: Readonly<{ health: HealthView; usage: UsageView }>) {
  const { t } = useTranslation();
  const factor = usage.real_time_factor == null ? '' : t('speech.overview.realTime', { vars: { factor: usage.real_time_factor } });
  const savedHint = usage.paid_rate_usd == null ? t('speech.overview.savedUnknown') : t('speech.overview.savedHint', { vars: { rate: usage.paid_rate_usd, model: usage.paid_rate_model } });
  const cards = [
    { label: t('speech.overview.availability'), value: health.problem ? t('speech.status.failed') : t('speech.problem.ok'), hint: health.version },
    { label: t('speech.overview.activeModel'), value: health.active_model || t('speech.unknown'), hint: t('speech.overview.activeModelHint', { vars: { device: health.device, type: health.compute_type } }) },
    { label: t('speech.overview.recordings'), value: usage.completed, hint: t('speech.overview.fromCache', { vars: { count: usage.from_cache } }) },
    { label: t('speech.overview.audio'), value: t('speech.minutes', { vars: { count: usage.audio_minutes } }), hint: '' },
    { label: t('speech.overview.failed'), value: usage.failed, hint: '' },
    { label: t('speech.overview.queue'), value: usage.queued, hint: t('speech.overview.running', { vars: { count: usage.running } }) },
    { label: t('speech.overview.average'), value: t('speech.seconds', { vars: { count: Math.round(usage.average_processing_ms / 1000) } }), hint: factor },
    { label: t('speech.overview.saved'), value: usage.cost_avoided_usd == null ? t('speech.unknown') : `$${usage.cost_avoided_usd}`, hint: savedHint },
  ];
  return (
    <Grid container spacing={2}>
      {cards.map((card) => (
        <Grid key={card.label} size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard label={card.label} value={card.value} hint={card.hint} />
        </Grid>
      ))}
    </Grid>
  );
}

interface Row {
  key: string;
  name: string;
  total: number;
  failed: number;
  audio_minutes: number;
}

function Breakdown({ title, rows }: Readonly<{ title: string; rows: Row[] }>) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
          {title}
        </Typography>
        {rows.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('speech.overview.empty')}
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small" aria-label={title}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('speech.overview.colName')}</TableCell>
                  <TableCell align="right">{t('speech.overview.colJobs')}</TableCell>
                  <TableCell align="right">{t('speech.overview.colFailed')}</TableCell>
                  <TableCell align="right">{t('speech.overview.colMinutes')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell component="th" scope="row">
                      {row.name}
                    </TableCell>
                    <TableCell align="right">{row.total}</TableCell>
                    <TableCell align="right">{row.failed}</TableCell>
                    <TableCell align="right">{row.audio_minutes}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>
    </Card>
  );
}

/** Tech › Speech Intelligence › Overview. */
export default function SpeechOverviewPage() {
  const { t } = useTranslation();
  const health = useQuery(WHISPER_HEALTH, { fetchPolicy: 'cache-and-network', pollInterval: 30_000 });
  const usage = useQuery(SPEECH_USAGE, { variables: { days: DAYS }, fetchPolicy: 'cache-and-network' });
  const healthView = health.data?.whisperHealth;
  const usageView = usage.data?.speechUsage;
  const error = health.error ?? usage.error;
  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('speech.overview.title')} subtitle={t('speech.overview.subtitle', { vars: { days: DAYS } })} />
      <QueryGuard loading={!healthView || !usageView ? !error : false} error={healthView && usageView ? undefined : error} errorText={parseApiError(error)}>
        {healthView && usageView ? (
          <Stack spacing={2.5}>
            {healthView.problem ? <Alert severity={healthView.problem === 'DISABLED' ? 'info' : 'error'}>{healthText(healthView, t)}</Alert> : null}
            {healthView.using_bootstrap_key ? <Alert severity="warning">{t('speech.overview.bootstrapKey')}</Alert> : null}
            <Cards health={healthView} usage={usageView} />
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 6 }}>
                <Breakdown title={t('speech.overview.byIntegration')} rows={usageView.by_integration.map((row) => ({ ...row, name: row.label }))} />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <Breakdown title={t('speech.overview.byProvider')} rows={usageView.by_provider.map((row) => ({ ...row, name: providerLabel(row.key, t) || t('speech.unknown') }))} />
              </Grid>
            </Grid>
          </Stack>
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
