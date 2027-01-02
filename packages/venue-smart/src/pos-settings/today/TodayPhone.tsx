import type { ReactNode } from 'react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useVenueSmartCopy } from '../../pos/shared/copy';
import { showPaise } from '../../pos/shared/money';
import type { TodaySummary } from '../settings.documents';

const KEY = 'venueSmartPos.today';

/** A payment method's name; table QR orders have their own. */
const methodKey = (method: TodaySummary['by_method'][number]['method']) => (method === 'QR' ? `${KEY}.QR` : `venueSmartPos.method.${method}`);

function Group({ testId, children }: Readonly<{ testId: string; children: ReactNode }>) {
  return (
    <Card variant="outlined" data-testid={testId}>
      <CardContent>
        <Stack spacing={1}>{children}</Stack>
      </CardContent>
    </Card>
  );
}

/** What it counts, quiet on the left; the figure, bold on the right. */
function Row({ label, value, testId }: Readonly<{ label: string; value: string | number; testId: string }>) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1.5 }} data-testid={testId}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        {value}
      </Typography>
    </Stack>
  );
}

/** Today at phone width, as the app draws it: the sales large, then the bills, what is still waiting and how guests paid. */
export default function TodayPhone({ summary, symbol }: Readonly<{ summary: TodaySummary; symbol: string }>) {
  const { t } = useVenueSmartCopy();
  const pct = summary.vs_previous_pct;
  const average = summary.average_order_paise;
  return (
    <Stack spacing={2} data-testid="settings-today">
      <Group testId="today-sales">
        <Stack data-testid="today-total">
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t(`${KEY}.total`)}
          </Typography>
          <Typography variant="h4" component="p" sx={{ fontWeight: 800 }}>
            {showPaise(summary.total_paise, symbol)}
          </Typography>
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="today-compare">
          {pct === null ? t(`${KEY}.noCompare`) : t(`${KEY}.vsYesterday`, { vars: { pct: Math.round(pct) } })}
        </Typography>
      </Group>
      <Group testId="today-bills">
        <Row testId="today-paid" label={t(`${KEY}.paidOrders`)} value={summary.paid_orders} />
        {average === null ? null : <Row testId="today-average" label={t(`${KEY}.average`)} value={showPaise(average, symbol)} />}
      </Group>
      <Group testId="today-waiting">
        <Row testId="today-open" label={t(`${KEY}.openBills`)} value={summary.open_bills} />
        <Row testId="today-held" label={t(`${KEY}.heldBills`)} value={summary.held_bills} />
        <Row testId="today-refunds" label={t(`${KEY}.refundsWaiting`)} value={summary.refunds_waiting} />
      </Group>
      <Group testId="today-methods">
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
          {t(`${KEY}.byMethod`)}
        </Typography>
        {summary.by_method.length === 0 ? (
          <Typography sx={{ color: 'text.secondary' }} data-testid="today-no-sales">
            {t(`${KEY}.noSales`)}
          </Typography>
        ) : null}
        {summary.by_method.map((row) => (
          <Row
            key={row.method}
            testId={`today-method-${row.method}`}
            label={t(`${KEY}.methodCount`, { vars: { method: t(methodKey(row.method)), count: row.count } })}
            value={showPaise(row.paise, symbol)}
          />
        ))}
      </Group>
    </Stack>
  );
}
