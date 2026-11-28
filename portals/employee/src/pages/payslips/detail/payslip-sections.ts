import { HR_ADJUSTMENT_TYPE_KEYS, formatCurrency, formatMonthKey } from '@duncit/utils';
import type { Translate } from '../../../lib/hr-format';
import type { PayslipAmount, PayslipDetail } from '../queries';
import type { PayslipRow } from './PayslipLineSection';

export interface PayslipSection {
  id: string;
  title: string;
  subtitle?: string;
  rows: PayslipRow[];
  total?: { label: string; amount: string };
}

/**
 * The payslip's blocks in reading order. A prorated line (joining, exit,
 * unpaid leave) shows the monthly figure under it, so the employee can see
 * why this month's amount is lower.
 */
export function payslipSections(t: Translate, locale: string, payslip: PayslipDetail): PayslipSection[] {
  const money = (value: number) => formatCurrency(value, payslip.currency, 2);
  const amountRows = (prefix: string, lines: PayslipAmount[]): PayslipRow[] =>
    lines.map((line, index) => ({
      key: `${prefix}-${index}`,
      label: line.label,
      secondary: line.amount === line.monthly_amount ? null : t('employeeSelf.payslip.monthly', { vars: { amount: money(line.monthly_amount) } }),
      amount: money(line.amount),
    }));

  return [
    { id: 'earnings', title: t('employeeSelf.payslip.earnings'), rows: amountRows('earning', payslip.earnings) },
    {
      id: 'variable',
      title: t('employeeSelf.payslip.variable'),
      rows: payslip.variable.map((line) => ({
        key: line.target_id,
        label: line.label,
        secondary: t('employeeSelf.payslip.variableLine', {
          vars: { month: formatMonthKey(line.target_month, locale), percent: line.completion_percent },
        }),
        amount: money(line.amount),
      })),
    },
    { id: 'deductions', title: t('employeeSelf.payslip.deductions'), rows: amountRows('deduction', payslip.deductions) },
    {
      id: 'adjustments',
      title: t('employeeSelf.payslip.adjustments'),
      rows: payslip.adjustments.map((line) => ({
        key: line.id,
        label: line.label,
        secondary: [t(HR_ADJUSTMENT_TYPE_KEYS[line.type]), line.note].filter(Boolean).join(' · '),
        amount: money(line.amount),
      })),
    },
    {
      id: 'employer',
      title: t('employeeSelf.payslip.employer'),
      subtitle: t('employeeSelf.payslip.employerHint'),
      rows: amountRows('employer', payslip.employer),
      total: { label: t('employeeSelf.payslip.employerTotal'), amount: money(payslip.employer_total) },
    },
  ];
}
