import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { venueSalesTrend } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import LoadState from '../common/LoadState';
import { useCurrencySymbol } from '../common/useCurrencySymbol';
import type { SalesReport } from '../insights/insights.documents';
import { showPaise } from '../pos/shared/money';
import type { LiveRead } from './useLiveDeskData';

function Methods({ sales }: Readonly<{ sales: SalesReport }>) {
  const { t } = useFloorCopy();
  const symbol = useCurrencySymbol();
  const paid = sales.by_method.filter((row) => row.paise > 0);
  if (paid.length === 0) {
    return (
      <Typography sx={{ color: 'text.secondary' }} data-testid="sales-none">
        {t('venueSmartWebFloor.liveDesk.sales.none')}
      </Typography>
    );
  }
  return (
    <Stack spacing={1.25} aria-label={t('venueSmartWebFloor.liveDesk.sales.byMethod')} role="list">
      {paid.map((row) => (
        <Box key={row.method} role="listitem" data-testid={`sales-method-${row.method}`}>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2">{t(`venueSmartPos.method.${row.method}`)}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {showPaise(row.paise, symbol)}
            </Typography>
          </Stack>
          <Box aria-hidden sx={{ height: 8, borderRadius: 1, bgcolor: 'action.hover', overflow: 'hidden' }}>
            <Box sx={{ height: '100%', width: `${Math.round((row.paise / sales.total_paise) * 100)}%`, bgcolor: 'primary.main' }} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

/** Today's sales: the total, how it moved against yesterday, and how much of it came in by UPI, cash and card. */
export default function SalesPanel({ read }: Readonly<{ read: LiveRead<SalesReport> }>) {
  const { t } = useFloorCopy();
  const symbol = useCurrencySymbol();
  const sales = read.data;
  return (
    <Card variant="outlined" sx={{ height: '100%' }} data-testid="live-sales">
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
            <Typography variant="h6" component="h2">
              {t('venueSmartWebFloor.liveDesk.sales.title')}
            </Typography>
            {sales ? (
              <Typography sx={{ color: 'text.secondary' }} data-testid="live-sales-trend">
                <Box component="span" sx={{ color: 'text.primary', fontWeight: 800, mr: 1 }} data-testid="live-sales-total">
                  {showPaise(sales.total_paise, symbol)}
                </Box>
                {venueSalesTrend(t, sales.vs_previous_pct, 'yesterday')}
              </Typography>
            ) : null}
          </Stack>
          <LoadState loading={!sales} error={sales ? null : read.error} failedKey="venueSmartCameras.common.loadFailed" onRetry={read.retry} testId="live-sales">
            {sales ? <Methods sales={sales} /> : null}
          </LoadState>
        </Stack>
      </CardContent>
    </Card>
  );
}
