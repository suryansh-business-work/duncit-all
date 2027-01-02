import { useState } from 'react';
import { Text } from 'tamagui';
import {
  allZero,
  clubAdminSeriesLabels,
  clubAdminTrendSeries,
  type ChartDatum,
  type ClubAdminTrendKey,
  type ClubAdminTrendPalette,
  type ClubAdminTrendPoint,
} from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { ChipSelectField } from '@/components/create-pod';
import { InsightsLine } from '@/components/host-manage/host-insights/InsightCharts';
import { useTranslation } from '@/hooks/useTranslation';
import { useTrendPalette } from '../tone';

/** Each series' line colour name, from the shared list — every key is in it. */
const PALETTE_OF = Object.fromEntries(
  clubAdminTrendSeries.map((item) => [item.key, item.palette]),
) as Record<ClubAdminTrendKey, ClubAdminTrendPalette>;

interface Props {
  trend: readonly ClubAdminTrendPoint[];
}

/**
 * The monthly trend, one series at a time — a phone has no room for four
 * lines and a legend, so the legend became the pill row that picks the line.
 * The series, their order and their palette are the shared list.
 */
export function TrendCard({ trend }: Readonly<Props>) {
  const { t } = useTranslation();
  const palette = useTrendPalette();
  const [series, setSeries] = useState<ClubAdminTrendKey>('pods');
  const labels = clubAdminSeriesLabels(t);
  const options = clubAdminTrendSeries.map((item) => ({
    value: item.key,
    label: labels[item.key],
  }));
  const data: ChartDatum[] = trend.map((point) => ({ label: point.label, value: point[series] }));

  return (
    <SurfaceCard gap={12} testID="club-dashboard-trend">
      <Text role="heading" fontSize={19} fontWeight="700" color="$color">
        {t('clubAdmin.dashboard.monthlyTrend')}
      </Text>
      <ChipSelectField
        label={t('clubAdmin.dashboard.monthlyTrend')}
        hideLabel
        options={options}
        value={series}
        onChange={(next) => setSeries(next as ClubAdminTrendKey)}
        testID="club-dashboard-series"
      />
      {allZero(data) ? (
        <Text testID="club-dashboard-trend-empty" fontSize={14} color="$muted">
          {t('clubAdmin.dashboard.trendEmpty')}
        </Text>
      ) : (
        <InsightsLine data={data} color={palette[PALETTE_OF[series]]} area={false} />
      )}
    </SurfaceCard>
  );
}
