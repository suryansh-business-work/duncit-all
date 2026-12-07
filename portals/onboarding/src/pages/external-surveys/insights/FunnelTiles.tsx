import { Box } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { durationText, rateText } from '../labels';
import type { InsightsData } from '../queries';

const K = 'externalSurveys.insights';

/** Views → starts → completions → verified, each with the rate from the step before, then time and drop-off. */
export default function FunnelTiles({ insights }: Readonly<{ insights: InsightsData }>) {
  const { t } = useTranslation();
  const tiles = [
    { key: 'views', value: insights.views, hint: t(`${K}.viewsHint`) },
    { key: 'starts', value: insights.starts, hint: t(`${K}.startRate`, { vars: { rate: rateText(t, insights.start_rate) } }) },
    { key: 'completions', value: insights.completions, hint: t(`${K}.completionRate`, { vars: { rate: rateText(t, insights.completion_rate) } }) },
    { key: 'verified', value: insights.verified, hint: t(`${K}.verifyRate`, { vars: { rate: rateText(t, insights.verify_rate) } }) },
    { key: 'avgTime', value: durationText(t, insights.avg_duration_seconds), hint: t(`${K}.avgTimeHint`) },
    { key: 'inProgress', value: insights.in_progress, hint: t(`${K}.stoppedBeforeFirst`, { vars: { n: insights.stopped_before_first } }) },
  ];
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)', xl: 'repeat(6, 1fr)' } }} data-testid="funnel-tiles">
      {tiles.map((tile) => (
        <StatCard key={tile.key} label={t(`${K}.${tile.key}`)} value={tile.value} hint={tile.hint} />
      ))}
    </Box>
  );
}
