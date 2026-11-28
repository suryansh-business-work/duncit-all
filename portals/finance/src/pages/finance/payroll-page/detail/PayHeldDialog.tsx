import { Stack, Typography } from '@mui/material';
import type { MutationPayHeldHrPayrollLineArgs } from '@duncit/gql-types';
import { formatCurrency, formatMonthKey } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { FINANCE_PAY_HELD_PAYROLL_LINE, type PayrollLineRow, type PayrollRunDetail } from '../queries';
import PayrollNoteForm from '../payroll-note';
import { useDecision } from './useDecision';

interface Props {
  line: Pick<PayrollLineRow, 'id' | 'employee_name' | 'net' | 'currency'>;
  run: Pick<PayrollRunDetail, 'month'>;
  onClose: () => void;
  onDone: () => void;
  onStale: () => void;
}

/**
 * Pay a salary HR held, once its reason is fixed. The dialog is the
 * confirmation: it names who is paid and how much, and that the bank account
 * is read again from the HR record, before the only button that sends it.
 */
export default function PayHeldDialog({ line, run, onClose, onDone, onStale }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const { submit, busy, error } = useDecision<MutationPayHeldHrPayrollLineArgs>(
    FINANCE_PAY_HELD_PAYROLL_LINE,
    t('financePayroll.payHeld.toastPaid'),
    { onDone, onStale },
  );
  const vars = {
    name: line.employee_name,
    amount: formatCurrency(line.net, line.currency, 2),
    month: formatMonthKey(run.month, locale),
  };

  return (
    <PayrollNoteForm
      title={t('financePayroll.payHeld.title', { vars })}
      message={
        <Stack spacing={1} component="span">
          <Typography component="span">{t('financePayroll.payHeld.intro', { vars })}</Typography>
          <Typography component="span" variant="body2">{t('financePayroll.payHeld.howItPays')}</Typography>
        </Stack>
      }
      label={t('financePayroll.payHeld.note')}
      hint={t('financePayroll.payHeld.noteHint')}
      required={false}
      confirmLabel={t('financePayroll.payHeld.confirm')}
      busy={busy}
      errorMessage={error}
      onClose={onClose}
      onSubmit={(values) => submit({ line_id: line.id, note: values.note || null })}
    />
  );
}
