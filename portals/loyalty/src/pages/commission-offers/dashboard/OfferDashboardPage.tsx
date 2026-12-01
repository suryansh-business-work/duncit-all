import { useQuery } from '@apollo/client/react';
import HandshakeIcon from '@mui/icons-material/Handshake';
import { useTranslation } from '@duncit/app-settings';
import { DuncitDashboard, type DashboardWidget } from '@duncit/dashboard';
import DashboardHeader from '../../../components/DashboardHeader';
import { useCurrencySymbol } from '../../../lib/useCurrencySymbol';
import { useMonthsParam } from '../../../lib/useMonthsParam';
import { COMMISSION_OFFER_CURRENCY, COMMISSION_OFFER_STATS, type CommissionOfferStats } from '../queries';
import { OfferPodsChart, OfferSplitChart, OfferWaivedChart } from './OfferCharts';
import { OfferCampaigns, OfferTopMembers } from './OfferRankings';
import OfferStatTiles from './OfferStatTiles';

/**
 * Loyalty > Commission Offers > Dashboard — who was given an offer, who used
 * it, how many hosted free, and what Duncit did not earn because of it.
 */
export default function OfferDashboardPage() {
  const { t } = useTranslation();
  const [months, setMonths] = useMonthsParam();
  const symbol = useCurrencySymbol(COMMISSION_OFFER_CURRENCY);
  const { data, loading, error } = useQuery<{ commissionOfferStats: CommissionOfferStats }>(COMMISSION_OFFER_STATS, {
    variables: { offer_id: null, months },
    fetchPolicy: 'cache-and-network',
  });
  const stats = data?.commissionOfferStats;
  const monthly = stats?.monthly ?? [];
  // A refetch keeps the last stats on screen; only a first read shows a spinner.
  const waiting = loading && !stats;

  const header = (
    <DashboardHeader
      icon={<HandshakeIcon color="primary" />}
      title={t('loyalty.commissionOffers.dashboardTitle')}
      subtitle={
        stats
          ? t('loyalty.commissionOffers.dashboardSubtitle', { vars: { running: stats.offers_running, total: stats.offers_total } })
          : undefined
      }
      errorText={error ? t('loyalty.common.loadError') : null}
      months={months}
      onMonthsChange={setMonths}
      periodLabel={t('loyalty.common.period')}
      monthsLabel={(n) => t('loyalty.common.lastMonths', { vars: { n } })}
    />
  );

  const widgets: DashboardWidget[] = [
    {
      id: 'commission-offer-tiles',
      bare: true,
      // Eight tiles at four a row always wrap, so the strip sizes to its content.
      fitContent: true,
      defaultLayout: { x: 0, y: 0, w: 12, h: 2 },
      minH: 2,
      content: <OfferStatTiles stats={stats} symbol={symbol} loading={waiting} />,
    },
    {
      id: 'commission-offer-waived',
      bare: true,
      defaultLayout: { x: 0, y: 2, w: 8, h: 6 },
      minW: 4,
      minH: 4,
      content: <OfferWaivedChart buckets={monthly} loading={waiting} />,
    },
    {
      id: 'commission-offer-split',
      bare: true,
      defaultLayout: { x: 8, y: 2, w: 4, h: 6 },
      minW: 3,
      minH: 4,
      content: <OfferSplitChart stats={stats} symbol={symbol} loading={waiting} />,
    },
    {
      id: 'commission-offer-pods',
      bare: true,
      defaultLayout: { x: 0, y: 8, w: 12, h: 6 },
      minW: 4,
      minH: 4,
      content: <OfferPodsChart buckets={monthly} loading={waiting} />,
    },
    {
      id: 'commission-offer-campaigns',
      bare: true,
      fitContent: true,
      defaultLayout: { x: 0, y: 14, w: 6, h: 6 },
      minW: 4,
      minH: 3,
      content: <OfferCampaigns campaigns={stats?.campaigns ?? []} symbol={symbol} loading={waiting} />,
    },
    {
      id: 'commission-offer-members',
      bare: true,
      fitContent: true,
      defaultLayout: { x: 6, y: 14, w: 6, h: 6 },
      minW: 4,
      minH: 3,
      content: <OfferTopMembers members={stats?.top_members ?? []} symbol={symbol} loading={waiting} />,
    },
  ];

  // Saved layouts are keyed on this id — never rename it.
  return <DuncitDashboard dashboardId="loyalty.commissionOffers" header={header} widgets={widgets} />;
}
