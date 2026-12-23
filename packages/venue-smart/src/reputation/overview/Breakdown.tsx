import { Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useReputationCopy } from '../copy';
import type { Dashboard } from '../reputation.documents';
import { ratingText } from '../reputation.rules';
import Panel from '../Panel';
import BarRow from './BarRow';

/** The period's Duncit feedback drawn out: stars, categories, the weekly rating and how people felt. */
export default function Breakdown({ feedback }: Readonly<{ feedback: Dashboard['feedback'] }>) {
  const { t } = useReputationCopy();
  const { formatDate } = useDateFormat({ timeZoneAware: true });
  const mostStars = Math.max(0, ...feedback.distribution.map((row) => row.count));
  const { sentiment } = feedback;
  const feelings = [
    ['positive', sentiment.positive_pct],
    ['neutral', sentiment.neutral_pct],
    ['negative', sentiment.negative_pct],
  ] as const;
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ '& > *': { flex: 1 } }}>
      <Stack spacing={2}>
        <Panel title={t('venueReputation.overview.distribution')} testId="reputation-distribution">
          {feedback.distribution.map((row) => (
            <BarRow key={row.stars} testId={`reputation-stars-${row.stars}`} label={t('venueReputation.common.stars', { vars: { count: row.stars } })} value={row.count} max={mostStars} caption={String(row.count)} />
          ))}
        </Panel>
        <Panel title={t('venueReputation.overview.sentiment')} testId="reputation-sentiment">
          {feelings.map(([key, pct]) => (
            <BarRow key={key} testId={`reputation-sentiment-${key}`} label={t(`venueReputation.overview.${key}`)} value={pct} max={100} caption={`${Math.round(pct)}%`} />
          ))}
        </Panel>
      </Stack>
      <Stack spacing={2}>
        <Panel title={t('venueReputation.overview.categories')} testId="reputation-categories">
          {feedback.categories.map((row) => (
            <BarRow key={row.category} testId={`reputation-category-${row.category}`} label={t(`venueReputation.categories.${row.category}`)} value={row.average} max={5} caption={ratingText(t, row.average)} />
          ))}
        </Panel>
        <Panel title={t('venueReputation.overview.trend')} testId="reputation-trend">
          {feedback.trend.map((week) => (
            <BarRow key={week.week_start} testId={`reputation-week-${week.week_start}`} label={formatDate(week.week_start)} value={week.average} max={5} caption={ratingText(t, week.average)} />
          ))}
        </Panel>
      </Stack>
    </Stack>
  );
}
