import type { MutationReturnHrPayrollRunArgs } from '@duncit/gql-types';
import { formatMonthKey } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { FINANCE_RETURN_PAYROLL, type PayrollRunDetail } from '../queries';
import PayrollNoteForm from '../payroll-note';
import { useDecision } from './useDecision';

interface Props {
  run: Pick<PayrollRunDetail, 'id' | 'month'>;
  onClose: () => void;
  onDone: () => void;
  onStale: () => void;
}

/** Finance declines to release: the run goes back to draft with what HR must change. */
export default function SendBackDialog({ run, onClose, onDone, onStale }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const { submit, busy, error } = useDecision<MutationReturnHrPayrollRunArgs>(FINANCE_RETURN_PAYROLL, t('financePayroll.sendBack.toastSent'), {
    onDone,
    onStale,
  });

  return (
    <PayrollNoteForm
      title={t('financePayroll.sendBack.title')}
      message={t('financePayroll.sendBack.intro', { vars: { month: formatMonthKey(run.month, locale) } })}
      label={t('financePayroll.sendBack.note')}
      hint={t('financePayroll.sendBack.noteHint')}
      required
      confirmLabel={t('financePayroll.sendBack.confirm')}
      confirmColor="warning"
      busy={busy}
      errorMessage={error}
      onClose={onClose}
      onSubmit={(values) => submit({ id: run.id, note: values.note })}
    />
  );
}
