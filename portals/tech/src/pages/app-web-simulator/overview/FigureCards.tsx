import { Grid } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { fileSize } from '../shared/format';
import type { OverviewFigures } from './queries';

const CARD = { xs: 6, sm: 4, md: 3, xl: 2 } as const;

/** Every figure of the overview. A rate with nothing behind it is a dash, not a zero. */
export default function FigureCards({ figures }: Readonly<{ figures: OverviewFigures }>) {
  const { t } = useTranslation();
  const rate = figures.automation_success_rate;
  const cards: { label: string; value: string | number }[] = [
    { label: t('simulator.figure.activeSessions'), value: figures.active_sessions },
    { label: t('simulator.figure.applications'), value: figures.applications },
    { label: t('simulator.figure.devices'), value: figures.devices },
    { label: t('simulator.figure.accounts'), value: figures.accounts },
    { label: t('simulator.figure.recordingsToday'), value: figures.recordings_today },
    { label: t('simulator.figure.signInsOk'), value: figures.sign_ins_ok },
    { label: t('simulator.figure.signInsFailed'), value: figures.sign_ins_failed },
    { label: t('simulator.figure.automationRuns'), value: figures.automation_runs },
    { label: t('simulator.figure.successRate'), value: typeof rate === 'number' ? `${rate}%` : '—' },
    { label: t('simulator.figure.videoProjects'), value: figures.video_projects },
    { label: t('simulator.figure.rendersPending'), value: figures.renders_pending },
    { label: t('simulator.figure.rendersCompleted'), value: figures.renders_completed },
    { label: t('simulator.figure.rendersFailed'), value: figures.renders_failed },
    { label: t('simulator.figure.tutorials'), value: figures.tutorials_published },
    { label: t('simulator.figure.storage'), value: fileSize(figures.storage_bytes) },
  ];
  return (
    <Grid container spacing={2}>
      {cards.map(({ label, value }) => (
        <Grid key={label} size={CARD}>
          <StatCard label={label} value={value} sx={{ height: '100%' }} />
        </Grid>
      ))}
    </Grid>
  );
}
