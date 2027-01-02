import { useQuery } from '@apollo/client/react';
import { Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useVenueSmartCopy, type VenueSmartT } from '../../pos/shared/copy';
import LoadState from '../../pos/shared/LoadState';
import { useReread } from '../../common/host';
import { useIsPhone } from '../../common/phone';
import { showPaise } from '../../pos/shared/money';
import { TODAY_SUMMARY, type TodaySummary } from '../settings.documents';
import TodayPhone from './TodayPhone';

interface Props {
  venueId: string;
  symbol: string;
}

const KEY = 'venueSmartWebPos.settings.today';

/** Today against yesterday, in the server's own words: up/down by a percent, or nothing to compare yet. */
function vsYesterday(pct: number | null, t: VenueSmartT): string {
  return pct === null ? t(`${KEY}.noCompare`) : t(`${KEY}.vsYesterday`, { vars: { pct: Math.round(pct) } });
}

function Summary({ summary, symbol }: Readonly<{ summary: TodaySummary; symbol: string }>) {
  const { t } = useVenueSmartCopy();
  const none = t('venueSmartWebPos.common.none');
  const cards = [
    { key: 'total', label: t(`${KEY}.total`), value: showPaise(summary.total_paise, symbol), hint: vsYesterday(summary.vs_previous_pct, t) },
    { key: 'paid', label: t(`${KEY}.paidOrders`), value: String(summary.paid_orders) },
    { key: 'average', label: t(`${KEY}.average`), value: summary.average_order_paise === null ? none : showPaise(summary.average_order_paise, symbol) },
    { key: 'open', label: t(`${KEY}.openBills`), value: String(summary.open_bills) },
    { key: 'held', label: t(`${KEY}.heldBills`), value: String(summary.held_bills) },
    { key: 'refunds', label: t(`${KEY}.refundsWaiting`), value: String(summary.refunds_waiting) },
  ];
  return (
    <Stack spacing={2} data-testid="settings-today">
      <Grid container spacing={2}>
        {cards.map((card) => (
          <Grid key={card.key} size={{ xs: 12, sm: 6, md: 4 }} data-testid={`today-${card.key}`}>
            <StatCard label={card.label} value={card.value} hint={card.hint} />
          </Grid>
        ))}
      </Grid>
      <Typography variant="subtitle1" component="h2">
        {t(`${KEY}.byMethod`)}
      </Typography>
      {summary.by_method.length === 0 ? (
        <Typography color="text.secondary" data-testid="today-no-sales">
          {t(`${KEY}.noSales`)}
        </Typography>
      ) : (
        <List dense aria-label={t(`${KEY}.byMethod`)}>
          {summary.by_method.map((row) => (
            <ListItem key={row.method} data-testid={`today-method-${row.method}`}>
              <ListItemText primary={t(`${KEY}.method`, { vars: { method: t(`${KEY}.${row.method}`), amount: showPaise(row.paise, symbol), count: row.count } })} />
            </ListItem>
          ))}
        </List>
      )}
    </Stack>
  );
}

/** Today's sales so far — total, paid bills, average, by payment — with the bills still open or held and the refunds waiting. */
export default function TodayTab({ venueId, symbol }: Readonly<Props>) {
  const reread = useReread();
  const isPhone = useIsPhone();
  const { data, error, refetch } = useQuery(TODAY_SUMMARY, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  if (data) {
    const View = isPhone ? TodayPhone : Summary;
    return <View summary={data.venueTodaySummary} symbol={symbol} />;
  }
  return (
    <LoadState loading error={error} onRetry={reread(refetch, 'pos.settings.today')} testId="settings-today">
      {null}
    </LoadState>
  );
}
