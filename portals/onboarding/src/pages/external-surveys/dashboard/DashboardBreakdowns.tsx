import { Box, Paper, Typography } from '@mui/material';
import type { SurveyKeyCount } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import CountBars from '../charts/CountBars';
import { audienceLabel, type Translate } from '../labels';
import type { DashboardData } from '../queries';

const K = 'externalSurveys.dashboard';

type Labeler = (t: Translate, key: string) => string;

/** Keys the server sends as they are (a utm_source someone typed) read as such; a missing one reads as "Not given". */
const raw: Labeler = (_t, key) => key;
const keyed =
  (prefix: string): Labeler =>
  (t, key) =>
    t(`${prefix}.${key}`);

function Breakdown({ title, rows, labelOf }: Readonly<{ title: string; rows: SurveyKeyCount[]; labelOf: Labeler }>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ p: 2 }} component="section" aria-label={title}>
      <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 700, mb: 1.5 }}>
        {title}
      </Typography>
      <CountBars
        label={title}
        emptyText={t(`${K}.noData`)}
        items={rows.map((row) => ({ key: row.key || '__none', label: row.key ? labelOf(t, row.key) : t(`${K}.notGiven`), count: row.count }))}
      />
    </Paper>
  );
}

/** Who answered, on what device, from which link source — external and internal side by side. */
export default function DashboardBreakdowns({ data }: Readonly<{ data: DashboardData }>) {
  const { t } = useTranslation();
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', xl: 'repeat(3, 1fr)' } }}>
      <Breakdown title={t(`${K}.byAudience`)} rows={data.by_audience} labelOf={audienceLabel} />
      <Breakdown title={t(`${K}.byDevice`)} rows={data.by_device} labelOf={keyed(`${K}.device`)} />
      <Breakdown title={t(`${K}.bySource`)} rows={data.by_source} labelOf={raw} />
      <Breakdown title={t(`${K}.byKind`)} rows={data.internal.by_kind} labelOf={audienceLabel} />
      <Breakdown title={t(`${K}.leadBySource`)} rows={data.internal.lead_by_source} labelOf={keyed(`${K}.leadSource`)} />
    </Box>
  );
}
