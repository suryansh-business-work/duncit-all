import { Box, Paper, Stack, Typography } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { InfoRow } from '@duncit/ui';
import { formatMoney } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { PayrollRunDetail } from '../queries';
import PayoutSummaryChips from './PayoutSummaryChips';
import StepRows from './StepRows';

const money = (value: number) => formatMoney(value, { decimals: 2 });

/**
 * The run at a glance: what it adds up to (held salaries included — the
 * release dialog counts what is actually paid), its pay dates, who approved,
 * released or sent it back, and, once released, where its payouts stand.
 */
export default function RunSummaryCard({ run }: Readonly<{ run: PayrollRunDetail }>) {
  const { t } = useTranslation();
  const { formatDay } = useDateFormat();
  const released = run.status === 'RELEASED' || run.status === 'COMPLETED';
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
      <Typography component="h2" variant="h6" sx={{ mb: 1.5 }}>
        {t('financePayroll.summary.title')}
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, columnGap: 4, rowGap: 0.5 }}>
        <InfoRow label={t('financePayroll.summary.employees')} value={String(run.totals.employees)} />
        <InfoRow label={t('financePayroll.summary.held')} value={String(run.totals.held)} />
        <InfoRow label={t('financePayroll.summary.gross')} value={money(run.totals.gross)} />
        <InfoRow label={t('financePayroll.summary.deductions')} value={money(run.totals.deductions)} />
        <InfoRow label={t('financePayroll.summary.net')} value={money(run.totals.net)} />
        <InfoRow label={t('financePayroll.summary.scheduled')} value={formatDay(run.scheduled_pay_date)} />
        <InfoRow label={t('financePayroll.summary.payOn')} value={run.pay_on ? formatDay(run.pay_on) : EM_DASH} />
        <StepRows label={t('financePayroll.summary.approvedBy')} noteLabel={t('financePayroll.summary.approvalNote')} step={run.approved} />
        <StepRows label={t('financePayroll.summary.releasedBy')} noteLabel={t('financePayroll.summary.releaseNote')} step={run.released} />
        <StepRows label={t('financePayroll.summary.returnedBy')} noteLabel={t('financePayroll.summary.returnNote')} step={run.returned} />
      </Box>
      {released ? (
        <Stack spacing={1} sx={{ mt: 2 }}>
          <Typography variant="subtitle2">{t('financePayroll.summary.payouts')}</Typography>
          <PayoutSummaryChips summary={run.payout_summary} />
        </Stack>
      ) : null}
    </Paper>
  );
}
