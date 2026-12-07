import { Box, Typography } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { durationText, rateText } from '../labels';
import type { DashboardData } from '../queries';

const K = 'externalSurveys.dashboard';
const GRID = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } } as const;

/** The headline numbers: external surveys and their funnel, then internal onboarding survey answers. */
export default function DashboardTiles({ data }: Readonly<{ data: DashboardData }>) {
  const { t } = useTranslation();
  const { external, internal } = data;
  const externalTiles = [
    { key: 'surveys', value: external.surveys, hint: t(`${K}.surveysHint`, { vars: { published: external.published, drafts: external.drafts, closed: external.closed } }) },
    { key: 'views', value: external.views, hint: t(`${K}.viewsHint`) },
    { key: 'starts', value: external.starts, hint: t(`${K}.startsHint`) },
    { key: 'completions', value: external.completions, hint: t(`${K}.completionRate`, { vars: { rate: rateText(t, external.completion_rate) } }) },
    { key: 'verified', value: external.verified, hint: t(`${K}.verifiedHint`) },
    { key: 'avgTime', value: durationText(t, external.avg_duration_seconds), hint: t(`${K}.avgTimeHint`) },
  ];
  const internalTiles = [
    { key: 'internalResponses', value: internal.responses, hint: t(`${K}.internalResponsesHint`) },
    { key: 'appResponses', value: internal.app_responses, hint: t(`${K}.appResponsesHint`) },
    { key: 'leadResponses', value: internal.lead_responses, hint: t(`${K}.leadResponsesHint`) },
  ];
  return (
    <>
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
        {t(`${K}.externalTitle`)}
      </Typography>
      <Box sx={GRID} data-testid="dashboard-external-tiles">
        {externalTiles.map((tile) => (
          <StatCard key={tile.key} label={t(`${K}.${tile.key}`)} value={tile.value} hint={tile.hint} />
        ))}
      </Box>
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
        {t(`${K}.internalTitle`)}
      </Typography>
      <Box sx={GRID} data-testid="dashboard-internal-tiles">
        {internalTiles.map((tile) => (
          <StatCard key={tile.key} label={t(`${K}.${tile.key}`)} value={tile.value} hint={tile.hint} />
        ))}
      </Box>
    </>
  );
}
