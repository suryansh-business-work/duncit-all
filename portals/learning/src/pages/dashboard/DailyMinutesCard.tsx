import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import DailyChart from '../../components/DailyChart';
import type { LearningDailyPoint } from '../../lib/types';

/** The day ranges the chart offers (the server accepts 7 to 90). */
export const DASHBOARD_RANGES = [7, 30, 90] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];
export const DEFAULT_RANGE: DashboardRange = 30;

/** Minutes watched per day over the last 7, 30 or 90 days. */
export default function DailyMinutesCard({ days, range, onRange }: Readonly<{ days: readonly LearningDailyPoint[]; range: DashboardRange; onRange: (range: DashboardRange) => void }>) {
  const { t } = useTranslation();
  const title = t('learning.chart.title');
  return (
    <SectionCard
      title={title}
      subtitle={t('learning.chart.subtitle')}
      action={
        <ToggleButtonGroup
          exclusive
          size="small"
          value={range}
          aria-label={t('learning.chart.rangeLabel')}
          onChange={(_event, next: DashboardRange | null) => next && onRange(next)}
        >
          {DASHBOARD_RANGES.map((value) => (
            <ToggleButton key={value} value={value}>
              {t('learning.chart.range', { vars: { days: value } })}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      }
    >
      <DailyChart days={days} title={title} />
    </SectionCard>
  );
}
