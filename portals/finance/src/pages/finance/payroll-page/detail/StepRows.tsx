import { InfoRow } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { PayrollRunDetail } from '../queries';

type Step = NonNullable<PayrollRunDetail['approved']>;

interface Props {
  label: string;
  noteLabel: string;
  step?: Step | null;
}

/** Who took one step of the run (approved, released, sent back) and when, with their note when they left one. */
export default function StepRows({ label, noteLabel, step }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  if (!step) return null;
  return (
    <>
      <InfoRow label={label} value={t('financePayroll.summary.stepBy', { vars: { name: step.by, when: formatDateTime(step.at) } })} />
      {step.note ? <InfoRow label={noteLabel} value={step.note} /> : null}
    </>
  );
}
