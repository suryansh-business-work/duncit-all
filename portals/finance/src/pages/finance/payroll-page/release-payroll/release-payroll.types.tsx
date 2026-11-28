import type { HrPayrollPayable } from '@duncit/gql-types';
import type { PayrollReleaseValues } from '@duncit/forms/schemas';

/** `{ pay_on: 'YYYY-MM-DD', note }` — the note trimmed, '' when left empty. */
export type ReleasePayrollValues = PayrollReleaseValues;

/** What releasing pays, as the server counts it: how many salaries, their net total in rupees, and how many HR held. */
export type ReleaseFigures = Pick<HrPayrollPayable, 'count' | 'net' | 'held'>;

export interface ReleasePayrollFormProps {
  /** The run's `YYYY-MM`. */
  month: string;
  /** Today on the admin time zone's calendar — the earliest pay date. */
  today: string;
  /** The pay day the payroll settings gave the run; the default pay date when it is not past. */
  scheduledPayDate: string;
  /** From the run on screen; re-read with it, so the confirmation always states the current figures. */
  figures: ReleaseFigures;
  busy: boolean;
  /** Why the server refused the last attempt. */
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (values: ReleasePayrollValues) => Promise<void> | void;
}
