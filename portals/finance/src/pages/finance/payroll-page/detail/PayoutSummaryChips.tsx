import { Chip, Stack } from '@mui/material';
import { HR_PAYOUT_STATUS_COLORS } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { PayrollRunDetail } from '../queries';

type Summary = PayrollRunDetail['payout_summary'];

/** Each count with its own words, in the order a salary moves; the colours are the shared payout ones. */
const ITEMS = [
  { field: 'paid', key: 'financePayroll.summary.paid', color: HR_PAYOUT_STATUS_COLORS.PAID },
  { field: 'processing', key: 'financePayroll.summary.processing', color: HR_PAYOUT_STATUS_COLORS.PROCESSING },
  { field: 'failed', key: 'financePayroll.summary.failed', color: HR_PAYOUT_STATUS_COLORS.FAILED },
  { field: 'waiting', key: 'financePayroll.summary.waiting', color: 'default' },
  { field: 'held', key: 'financePayroll.summary.heldCount', color: 'warning' },
] as const satisfies ReadonlyArray<{ field: keyof Summary; key: string; color: string }>;

/** Where a released run's salaries stand with Razorpay. Paid counts only what Razorpay confirmed. */
export default function PayoutSummaryChips({ summary }: Readonly<{ summary: Summary }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} useFlexGap role="group" aria-label={t('financePayroll.summary.payouts')} sx={{ flexWrap: 'wrap' }}>
      {ITEMS.map(({ field, key, color }) => (
        <Chip
          key={field}
          size="small"
          color={color}
          variant={summary[field] > 0 ? 'filled' : 'outlined'}
          label={t(key, { vars: { count: summary[field] } })}
        />
      ))}
    </Stack>
  );
}
