import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { formatMonthKey } from '@duncit/utils';
import { payrollMoney } from '../labels';
import type { PayrollAmountRow, PayrollLineDetail } from '../queries';
import AmountList, { type AmountItem } from './AmountList';

/**
 * The salary as its payslip will read: days, earnings (prorated against the
 * monthly figure), target-linked pay with its month and completion, deductions
 * and employer costs, with each part's total.
 */
export default function LineBreakdown({ line }: Readonly<{ line: PayrollLineDetail }>) {
  const { t, locale } = useTranslation();
  const money = (value: number) => payrollMoney(value, line.currency);
  const amounts = (rows: readonly PayrollAmountRow[], prefix: string): AmountItem[] =>
    rows.map((row, index) => ({
      key: `${prefix}-${index}`,
      value: money(row.amount),
      label:
        row.amount === row.monthly_amount ? (
          row.label
        ) : (
          <>
            {row.label}{' '}
            <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
              {t('hrOps.payroll.line.ofMonthly', { vars: { amount: money(row.monthly_amount) } })}
            </Typography>
          </>
        ),
    }));
  const variable: AmountItem[] = line.variable.map((item) => ({
    key: item.target_id,
    value: money(item.amount),
    label: t('hrOps.payroll.line.variableItem', {
      vars: { label: item.label, month: formatMonthKey(item.target_month, locale), percent: item.completion_percent, base: money(item.base_amount) },
    }),
  }));
  return (
    <Stack spacing={2}>
      <Typography variant="body2" data-testid="hr-line-days">
        {t('hrOps.payroll.line.days', { vars: { payable: line.payable_days, total: line.days_in_month, lop: line.lop_days } })}
      </Typography>
      <AmountList title={t('hrOps.payroll.line.earnings')} items={amounts(line.earnings, 'earning')} testId="hr-line-earnings" />
      <AmountList title={t('hrOps.payroll.line.variable')} items={variable} testId="hr-line-variable" />
      <AmountList
        title={t('hrOps.payroll.line.deductions')}
        items={amounts(line.deductions, 'deduction')}
        total={{ label: t('hrOps.payroll.line.deductionsTotal'), value: money(line.deductions_total) }}
        testId="hr-line-deductions"
      />
      <AmountList title={t('hrOps.payroll.line.employer')} items={amounts(line.employer, 'employer')} total={{ label: t('hrOps.payroll.line.employerTotal'), value: money(line.employer_total) }} testId="hr-line-employer" />
    </Stack>
  );
}
