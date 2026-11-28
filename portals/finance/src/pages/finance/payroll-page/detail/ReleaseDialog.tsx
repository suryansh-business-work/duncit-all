import type { MutationReleaseHrPayrollRunArgs } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { FINANCE_RELEASE_PAYROLL, type PayrollRunDetail } from '../queries';
import ReleasePayrollForm from '../release-payroll';
import { useAdminToday } from '../useAdminToday';
import { useDecision } from './useDecision';

interface Props {
  run: Pick<PayrollRunDetail, 'id' | 'month' | 'scheduled_pay_date' | 'revision' | 'payable'>;
  onClose: () => void;
  /** Released: close, then re-read the run, its salaries and its history. */
  onDone: () => void;
  /** Refused as changed: re-read the run (the dialog stays open on its new figures). */
  onStale: () => void;
}

/**
 * Wires the release form to the server. The figures and the revision sent
 * back are those of the run on screen, so a run that changed since — HR sent
 * it back and approved it again — is refused rather than released unseen.
 */
export default function ReleaseDialog({ run, onClose, onDone, onStale }: Readonly<Props>) {
  const { t } = useTranslation();
  const today = useAdminToday();
  const { submit, busy, error } = useDecision<MutationReleaseHrPayrollRunArgs>(FINANCE_RELEASE_PAYROLL, t('financePayroll.release.toastReleased'), {
    onDone,
    onStale,
  });

  return (
    <ReleasePayrollForm
      month={run.month}
      today={today}
      scheduledPayDate={run.scheduled_pay_date}
      figures={run.payable}
      busy={busy}
      errorMessage={error}
      onClose={onClose}
      onSubmit={(values) => submit({ id: run.id, pay_on: values.pay_on, note: values.note || null, expected_revision: run.revision })}
    />
  );
}
