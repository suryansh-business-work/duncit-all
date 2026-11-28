import { Box } from '@mui/material';
import { formatDateTime, formatDay, useTranslation } from '@duncit/app-settings';
import { InfoRow, SectionCard } from '@duncit/ui';
import { formatCurrency } from '@duncit/utils';
import type { PayslipDetail } from '../queries';

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' } };

/** What the month adds up to, the days it paid for, and where and when the money went. */
export default function PayslipSummaryCard({ payslip }: Readonly<{ payslip: PayslipDetail }>) {
  const { t } = useTranslation();
  const money = (value: number) => formatCurrency(value, payslip.currency, 2);
  const notYet = t('employeeSelf.payslip.notYet');

  return (
    <>
      <SectionCard title={t('employeeSelf.payslip.summary')}>
        <Box sx={grid} data-testid="payslip-summary">
          <InfoRow label={t('employeeSelf.payslip.gross')} value={money(payslip.gross)} />
          <InfoRow label={t('employeeSelf.payslip.deductionsTotal')} value={money(payslip.deductions_total)} />
          <InfoRow label={t('employeeSelf.payslip.net')} value={money(payslip.net)} />
          <InfoRow
            label={t('employeeSelf.payslip.daysPaid')}
            value={t('employeeSelf.payslip.daysPaidValue', { vars: { paid: payslip.payable_days, total: payslip.days_in_month } })}
          />
          <InfoRow label={t('employeeSelf.payslip.unpaidDays')} value={String(payslip.lop_days)} />
        </Box>
      </SectionCard>
      <SectionCard title={t('employeeSelf.payslip.payment')}>
        <Box sx={grid} data-testid="payslip-payment">
          <InfoRow
            label={t('employeeSelf.payslip.bank')}
            value={payslip.bank_last4 ? t('employeeSelf.payslip.bankValue', { vars: { last4: payslip.bank_last4 } }) : notYet}
          />
          <InfoRow label={t('employeeSelf.payslip.payDate')} value={payslip.pay_on ? formatDay(payslip.pay_on) : notYet} />
          <InfoRow label={t('employeeSelf.payslip.paidAt')} value={payslip.paid_at ? formatDateTime(payslip.paid_at) : notYet} />
          <InfoRow label={t('employeeSelf.payslip.reference')} value={payslip.reference ?? notYet} />
        </Box>
      </SectionCard>
    </>
  );
}
