import { useTheme } from '@mui/material/styles';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import DoughnutCard from '../../../components/DoughnutCard';
import MonthlyBarChart from '../../../components/MonthlyBarChart';
import { componentLabels } from '../labels';
import type { CommissionOfferStats, OfferMonth } from '../queries';

interface MonthlyProps {
  buckets: OfferMonth[];
  loading: boolean;
}

/** Pods created with an offer, month by month. */
export function OfferPodsChart({ buckets, loading }: Readonly<MonthlyProps>) {
  const { t } = useTranslation();
  const { palette } = useTheme();
  return (
    <MonthlyBarChart
      title={t('loyalty.commissionOffers.podsChartTitle')}
      caption={t('loyalty.commissionOffers.podsChartCaption')}
      ariaLabel={t('loyalty.commissionOffers.podsChartTitle')}
      buckets={buckets}
      series={[{ label: t('loyalty.commissionOffers.chartPods'), value: (b) => b.pods, color: palette.info.main }]}
      loading={loading}
      emptyText={t('loyalty.commissionOffers.chartEmpty')}
    />
  );
}

/** What Duncit did not earn, by the month the pods settled in. */
export function OfferWaivedChart({ buckets, loading }: Readonly<MonthlyProps>) {
  const { t } = useTranslation();
  const { palette } = useTheme();
  return (
    <MonthlyBarChart
      title={t('loyalty.commissionOffers.waivedChartTitle')}
      caption={t('loyalty.commissionOffers.waivedChartCaption')}
      ariaLabel={t('loyalty.commissionOffers.waivedChartTitle')}
      buckets={buckets}
      series={[{ label: t('loyalty.commissionOffers.chartWaived'), value: (b) => b.waived, color: palette.error.main }]}
      loading={loading}
      emptyText={t('loyalty.commissionOffers.chartEmpty')}
    />
  );
}

interface SplitProps {
  stats?: CommissionOfferStats;
  symbol: string;
  loading: boolean;
}

/** Which of Duncit's charges the money given up would have come from. A charge that grew shows as none. */
export function OfferSplitChart({ stats, symbol, loading }: Readonly<SplitProps>) {
  const { t } = useTranslation();
  const { palette } = useTheme();
  const labels = componentLabels(t);
  const slice = (label: string, value: number | undefined, color: string) => ({ label, value: Math.max(0, value ?? 0), color });
  return (
    <DoughnutCard
      title={t('loyalty.commissionOffers.splitTitle')}
      caption={t('loyalty.commissionOffers.splitCaption')}
      ariaLabel={t('loyalty.commissionOffers.splitTitle')}
      slices={[
        slice(labels.PLATFORM_FEE, stats?.waived_platform_fee, palette.primary.main),
        slice(labels.HOST_COMMISSION, stats?.waived_host_commission, palette.info.main),
        slice(labels.VENUE_COMMISSION, stats?.waived_venue_commission, palette.success.main),
        slice(labels.CLUB_ADMIN, stats?.waived_club_admin, palette.warning.main),
      ]}
      loading={loading}
      emptyText={t('loyalty.commissionOffers.chartEmpty')}
      formatValue={(value) => formatMoney(value, { symbol })}
    />
  );
}
