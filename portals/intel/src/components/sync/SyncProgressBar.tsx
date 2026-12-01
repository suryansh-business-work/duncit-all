import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import type { IntelSyncProgress } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Where the run is, in words: the stage, and what is being read when the server says. */
function stageLabel(run: IntelSyncProgress, t: Translate): string {
  if (run.status === 'QUEUED') return t('intel.sync.progress.queued');
  if (run.stage === 'CLEANING') return t('intel.sync.progress.cleaning');
  if (run.stage === 'READING') return run.item ? t('intel.sync.progress.readingItem', { vars: { item: run.item } }) : t('intel.sync.progress.reading');
  return t('intel.sync.progress.starting');
}

interface Props {
  run: IntelSyncProgress;
  /** The connector's name, for the bar's accessible label. */
  name: string;
}

/** One sync's progress: a bar with its percentage, what it is reading and what it has done so far. */
export default function SyncProgressBar({ run, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const waiting = run.status === 'QUEUED';
  const label = stageLabel(run, t);
  const percent = t('intel.sync.progress.percent', { vars: { percent: run.percent } });
  return (
    <Box sx={{ mt: 1 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', mb: 0.5 }}>
        <Typography variant="caption" color="text.secondary" noWrap title={label} sx={{ flex: 1, minWidth: 0 }}>{label}</Typography>
        {!waiting && <Typography variant="caption" sx={{ fontWeight: 700 }}>{percent}</Typography>}
      </Stack>
      <LinearProgress
        variant={waiting ? 'indeterminate' : 'determinate'}
        value={waiting ? undefined : run.percent}
        aria-label={t('intel.sync.progress.label', { vars: { name } })}
        aria-valuetext={waiting ? label : `${percent}, ${label}`}
        sx={{ borderRadius: 1 }}
      />
      {!waiting && (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
          {t('intel.sync.progress.counts', { vars: { indexed: run.stats.indexed, unchanged: run.stats.unchanged, failed: run.stats.failed } })}
        </Typography>
      )}
    </Box>
  );
}
