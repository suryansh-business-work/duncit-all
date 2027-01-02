import { useQuery } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { venueAverageOrder, venueSalesTrend } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useReread } from '../common/host';
import LoadState from '../common/LoadState';
import { reportFiguresSx } from '../common/phone';
import { useCurrencySymbol } from '../common/useCurrencySymbol';
import { showPaise } from '../pos/shared/money';
import Figure from './Figure';
import { WEB_SALES_REPORT, type SalesReport } from './insights.documents';
import { salesVars, type InsightWindow } from './insightWindow';

interface FiguresProps {
  sales: SalesReport;
  /** What came before: yesterday for today, else the same number of days before. */
  against: 'yesterday' | 'before';
}

function SalesFigures({ sales, against }: Readonly<FiguresProps>) {
  const { t } = useFloorCopy();
  const symbol = useCurrencySymbol();
  const inRupees = (paise: number) => showPaise(paise, symbol);
  return (
    <Stack spacing={1.5}>
      <Stack direction="row" sx={[{ flexWrap: 'wrap', gap: 1 }, reportFiguresSx]}>
        <Figure testId="sales-total" label={t('venueSmartCameras.insights.sales.total')} value={inRupees(sales.total_paise)} strong />
        <Figure testId="sales-orders" label={t('venueSmartCameras.insights.sales.paidOrders')} value={sales.paid_orders} />
        <Figure testId="sales-average" label={t('venueSmartCameras.insights.sales.average')} value={venueAverageOrder(t, sales, inRupees)} />
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="sales-trend">
        {venueSalesTrend(t, sales.vs_previous_pct, against)}
      </Typography>
    </Stack>
  );
}

interface Props {
  venueId: string;
  window: InsightWindow;
  timeZone: string;
  against: FiguresProps['against'];
}

/** What the venue sold over the period: sales, paid orders, the average order and how that moved. */
export default function SalesCard({ venueId, window, timeZone, against }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { data, error, refetch } = useQuery(WEB_SALES_REPORT, { variables: salesVars(venueId, window, timeZone), fetchPolicy: 'cache-and-network' });
  const sales = data?.venueSalesReport;
  return (
    <Card variant="outlined" data-testid="sales">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            {t('venueSmartCameras.insights.sales.title')}
          </Typography>
          <LoadState loading={!sales} error={sales ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'sales')} testId="sales">
            {sales ? <SalesFigures sales={sales} against={against} /> : null}
          </LoadState>
        </Stack>
      </CardContent>
    </Card>
  );
}
