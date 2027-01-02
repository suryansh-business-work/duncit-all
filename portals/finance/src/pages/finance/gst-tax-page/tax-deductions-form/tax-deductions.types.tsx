import type { Control } from 'react-hook-form';
import type { TaxDeductionOutput, TaxDeductionValues } from '@duncit/forms/schemas';

export type { TaxDeductionOutput, TaxDeductionValues };

export interface TaxDeductionFormProps {
  /** What Finance has saved: the form opens on it and re-opens on it after a save. */
  values: TaxDeductionValues;
  busy: boolean;
  errorMessage?: string | null;
  onSubmit: (values: TaxDeductionOutput) => Promise<void> | void;
}

export interface TaxSectionProps {
  control: Control<TaxDeductionValues, unknown, TaxDeductionOutput>;
}
