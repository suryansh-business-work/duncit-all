import { Grid, Stack } from '@mui/material';
import { InfoRow, SectionCard, StatusChip, type StatusColorMap } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { fileSize } from '../shared/format';
import { labelOf } from '../shared/labels';
import { WORKER_KEY } from './labels';
import type { Worker } from './queries';

const MB = 1024 * 1024;

const COLOR: StatusColorMap = { connected: 'success', missing: 'error', unset: 'default' };

const stateOf = ({ connected, configured }: Worker): string => {
  if (connected) return 'connected';
  return configured ? 'missing' : 'unset';
};

const STATE_KEY = {
  connected: 'simulator.worker.connected',
  missing: 'simulator.worker.notConnected',
  unset: 'simulator.worker.notConfigured',
};

/** What one worker says of itself. A worker that does not answer has no figures, so none are shown. */
function WorkerCard({ worker }: Readonly<{ worker: Worker }>) {
  const { t } = useTranslation();
  const state = stateOf(worker);
  return (
    <SectionCard title={labelOf(WORKER_KEY, worker.kind, t)} subtitle={worker.version || undefined} action={<StatusChip status={state} colorMap={COLOR} label={labelOf(STATE_KEY, state, t)} />}>
      {worker.connected ? (
        <Stack spacing={1}>
          <InfoRow variant="split" label={t('simulator.worker.inUse')} value={t('simulator.worker.of', { vars: { used: String(worker.active), all: String(worker.capacity) } })} />
          <InfoRow variant="split" label={t('simulator.worker.cpu')} value={`${worker.cpu_percent}%`} />
          <InfoRow
            variant="split"
            label={t('simulator.worker.memory')}
            value={t('simulator.worker.of', { vars: { used: fileSize(worker.memory_mb * MB), all: fileSize(worker.memory_limit_mb * MB) } })}
          />
          <InfoRow variant="split" label={t('simulator.worker.disk')} value={fileSize(worker.disk_free_mb * MB)} />
        </Stack>
      ) : (
        t('simulator.worker.noFigures')
      )}
    </SectionCard>
  );
}

export default function WorkerCards({ workers }: Readonly<{ workers: readonly Worker[] }>) {
  return (
    <Grid container spacing={2}>
      {workers.map((worker) => (
        <Grid key={worker.kind} size={{ xs: 12, md: 6 }}>
          <WorkerCard worker={worker} />
        </Grid>
      ))}
    </Grid>
  );
}
