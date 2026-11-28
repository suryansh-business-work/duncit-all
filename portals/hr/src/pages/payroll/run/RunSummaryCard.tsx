import { Box, Divider, Stack } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { InfoRow, SectionCard } from '@duncit/ui';
import { formatDateTime, formatDay, useTranslation } from '@duncit/app-settings';
import { PAYROLL_SOURCE_KEYS, payrollMoney } from '../labels';
import type { PayrollRunDetail } from '../queries';
import RunSteps from './RunSteps';

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(6, 1fr)' } };

/** The run at a glance: its totals, its dates, who computed it and every step it went through. */
export default function RunSummaryCard({ run }: Readonly<{ run: PayrollRunDetail }>) {
  const { t } = useTranslation();
  const { totals } = run;
  const computed = run.computed_at
    ? t('hrOps.payroll.run.computedBy', { vars: { name: run.computed_by, when: formatDateTime(run.computed_at) } })
    : run.computed_by;
  return (
    <SectionCard title={t('hrOps.payroll.run.summaryTitle')}>
      <Stack spacing={2}>
        <Box sx={grid} data-testid="hr-run-totals">
          <InfoRow label={t('hrOps.payroll.run.employees')} value={totals.employees} />
          <InfoRow label={t('hrOps.payroll.run.held')} value={totals.held} />
          <InfoRow label={t('hrOps.payroll.run.gross')} value={payrollMoney(totals.gross)} />
          <InfoRow label={t('hrOps.payroll.run.deductions')} value={payrollMoney(totals.deductions)} />
          <InfoRow label={t('hrOps.payroll.run.net')} value={payrollMoney(totals.net)} valueWeight={700} />
          <InfoRow label={t('hrOps.payroll.run.employer')} value={payrollMoney(totals.employer)} />
        </Box>
        <Divider />
        <Box sx={grid}>
          <InfoRow label={t('hrOps.payroll.run.scheduledPayDate')} value={formatDay(run.scheduled_pay_date)} />
          <InfoRow label={t('hrOps.payroll.run.payOn')} value={run.pay_on ? formatDay(run.pay_on) : EM_DASH} />
          <InfoRow label={t('hrOps.payroll.run.source')} value={t(PAYROLL_SOURCE_KEYS[run.source])} />
          <InfoRow label={t('hrOps.payroll.run.computed')} value={computed} sx={{ gridColumn: { md: 'span 3' } }} />
        </Box>
        {run.status === 'APPROVED' && (
          <InfoRow
            label={t('hrOps.payroll.run.payable')}
            value={t('hrOps.payroll.run.payableValue', { count: run.payable.count, vars: { net: payrollMoney(run.payable.net), held: run.payable.held } })}
            testId="hr-run-payable"
          />
        )}
        <RunSteps run={run} />
      </Stack>
    </SectionCard>
  );
}
