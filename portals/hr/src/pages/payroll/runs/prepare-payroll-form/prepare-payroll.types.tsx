import type { PayrollMonthValues } from '@duncit/forms/schemas';

export type PreparePayrollValues = PayrollMonthValues;

export interface PreparePayrollFormProps {
  /** `YYYY-MM` offered first. */
  defaultMonth: string;
  /** Resolves true once the run exists. */
  onSubmit: (values: PreparePayrollValues) => Promise<boolean>;
  onCancel: () => void;
}
