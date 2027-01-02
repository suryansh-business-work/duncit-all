import { Stack, Typography } from '@mui/material';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import { venueAverageOrder, venueSalesTrend } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useCurrencySymbol } from '../common/useCurrencySymbol';
import Figure from '../insights/Figure';
import { showPaise } from '../pos/shared/money';
import { HomeCard } from './HomeCard';
import { salesFiguresSx, trendSx } from './homePhone';
import type { TodaySales } from './home.documents';

/** Sales today: the amount against yesterday, and how many orders were paid. */
export default function SalesToday({ sales }: Readonly<{ sales: TodaySales }>) {
  const { t } = useFloorCopy();
  const symbol = useCurrencySymbol();
  const inRupees = (paise: number) => showPaise(paise, symbol);
  return (
    <HomeCard title={t('venueSmart.home.salesTitle')} titleInside testId="venue-smart-home-sales">
      <Stack direction="row" sx={[{ flexWrap: 'wrap', gap: 1 }, salesFiguresSx]}>
        <Figure testId="venue-smart-home-sales-total" label={t('venueSmartCameras.insights.sales.total')} value={inRupees(sales.total_paise)} strong />
        <Figure testId="venue-smart-home-sales-orders" label={t('venueSmart.home.orders')} value={sales.paid_orders} />
        <Figure testId="venue-smart-home-sales-average" label={t('venueSmartCameras.insights.sales.average')} value={venueAverageOrder(t, sales, inRupees)} />
      </Stack>
      <Typography variant="body2" sx={[{ color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 1 }, trendSx(sales.vs_previous_pct)]} data-testid="venue-smart-home-sales-trend">
        {(sales.vs_previous_pct ?? 0) > 0 ? <TrendingUpIcon aria-hidden fontSize="small" /> : null}
        {venueSalesTrend(t, sales.vs_previous_pct, 'yesterday')}
      </Typography>
    </HomeCard>
  );
}
