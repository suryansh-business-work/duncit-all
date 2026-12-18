import { Stack, Typography } from '@mui/material';
import { formatMoney } from '@duncit/utils';
import { usePlanCopy } from './copy';
import type { PlanQuote } from './plans.documents';

/** Paise as rupees with its paise kept: a GST line is rarely a whole rupee. */
export const billRupees = (paise: number): string => formatMoney(paise / 100, { decimals: 2 });

function Line({ label, value, strong = false }: Readonly<{ label: string; value: string; strong?: boolean }>) {
  const weight = strong ? 800 : 400;
  return (
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
      <Typography sx={{ fontWeight: weight }}>{label}</Typography>
      <Typography sx={{ fontWeight: weight }}>{value}</Typography>
    </Stack>
  );
}

/** The server's bill for a plan, line by line. */
export default function PlanBill({ quote }: Readonly<{ quote: PlanQuote }>) {
  const { t } = usePlanCopy();
  return (
    <Stack spacing={1} data-testid="plan-bill">
      <Line label={t('venuePlans.checkout.price')} value={billRupees(quote.price_paise)} />
      {quote.credit_paise > 0 ? <Line label={t('venuePlans.checkout.credit')} value={`− ${billRupees(quote.credit_paise)}`} /> : null}
      {quote.gst_pct > 0 ? <Line label={t('venuePlans.checkout.gst', { vars: { pct: quote.gst_pct } })} value={billRupees(quote.gst_paise)} /> : null}
      <Line strong label={t('venuePlans.checkout.total')} value={billRupees(quote.total_paise)} />
    </Stack>
  );
}
