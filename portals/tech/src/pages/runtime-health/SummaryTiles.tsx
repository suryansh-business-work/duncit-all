import { Chip, Paper, Stack, Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { deploymentStatusMeta, shortSha, type RuntimeHealthOverview } from './queries';

interface TileProps {
  label: string;
  value: string;
  testId: string;
  tone?: 'error' | 'default';
}

function Tile({ label, value, testId, tone = 'default' }: Readonly<TileProps>) {
  return (
    <Paper variant="outlined" sx={{ p: 2, flex: 1, minWidth: 160 }}>
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>{label}</Typography>
      <Typography variant="h5" data-testid={testId} sx={{ color: tone === 'error' ? 'error.main' : 'text.primary' }}>
        {value}
      </Typography>
    </Paper>
  );
}

/** The four numbers read first: errors, crashes, what is running, how the last deploy went. */
export default function SummaryTiles({ overview }: Readonly<{ overview: RuntimeHealthOverview }>) {
  const { t } = useTranslation();
  const latest = overview.deployments[0];
  const meta = latest ? deploymentStatusMeta(latest.status) : null;

  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
      <Tile
        label={t('tech.runtimeHealth.totalErrors')}
        value={String(overview.totalErrors)}
        testId="runtime-total-errors"
        tone={overview.totalErrors > 0 ? 'error' : 'default'}
      />
      <Tile
        label={t('tech.runtimeHealth.totalCrashes')}
        value={String(overview.totalCrashes)}
        testId="runtime-total-crashes"
        tone={overview.totalCrashes > 0 ? 'error' : 'default'}
      />
      <Tile
        label={t('tech.runtimeHealth.runningRelease', { vars: { environment: overview.environment } })}
        value={shortSha(overview.release) || t('tech.runtimeHealth.unknownRelease')}
        testId="runtime-release"
      />
      <Paper variant="outlined" sx={{ p: 2, flex: 1, minWidth: 160 }}>
        <Typography variant="overline" sx={{ color: 'text.secondary' }}>{t('tech.runtimeHealth.lastDeploy')}</Typography>
        {latest && meta ? (
          <Stack spacing={0.5} data-testid="runtime-last-deploy">
            <Chip size="small" color={meta.color} label={meta.key ? t(meta.key) : latest.status} sx={{ alignSelf: 'flex-start' }} />
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {shortSha(latest.release)} · {formatDateTime(latest.startedAt)}
            </Typography>
          </Stack>
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="runtime-last-deploy">
            {t('tech.runtimeHealth.noDeploys')}
          </Typography>
        )}
      </Paper>
    </Stack>
  );
}
