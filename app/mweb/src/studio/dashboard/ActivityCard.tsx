import { Typography } from '@mui/material';
import { STUDIO_ACTIVITY_COPY, compactAmount, studioActivityBars, type StudioEarnings, type StudioHomeId } from '@duncit/utils';
import { useStudioCopy } from '../useStudioCopy';
import DashboardCard from './DashboardCard';
import TrendBars from './TrendBars';

/** How busy the period was: events for a venue, pods for a host or club, orders for a brand. Native twin: ActivityCard. */
export default function ActivityCard({ id, earnings }: Readonly<{ id: StudioHomeId; earnings: StudioEarnings | null }>) {
  const { t } = useStudioCopy();
  // While it loads or after it failed, the earnings card says which.
  if (!earnings) return null;
  const copy = STUDIO_ACTIVITY_COPY[id];
  const bars = studioActivityBars(id, earnings.bars);
  return (
    <DashboardCard testId="studio-activity" title={t(copy.title)} info={t(copy.info)}>
      {bars.some((bar) => bar.value > 0) ? (
        <TrendBars testId="activity" bars={bars} format={compactAmount} height={120} />
      ) : (
        <Typography data-testid="activity-empty" sx={{ fontSize: 14, color: 'text.secondary' }}>
          {t(copy.empty)}
        </Typography>
      )}
      <Typography data-testid="activity-caption" sx={{ fontSize: 12, color: 'text.secondary' }}>
        {t(copy.caption)}
      </Typography>
    </DashboardCard>
  );
}
