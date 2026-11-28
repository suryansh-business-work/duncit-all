import type { PayrollSettingsValues } from '@duncit/forms/schemas';
import type { PayrollSettingsRecord } from '../../queries';

export type PayrollSettingsFormValues = PayrollSettingsValues;

export interface PayrollSettingsFormProps {
  settings: PayrollSettingsRecord;
  /** Resolves true once saved. */
  onSubmit: (values: PayrollSettingsFormValues) => Promise<boolean>;
}
