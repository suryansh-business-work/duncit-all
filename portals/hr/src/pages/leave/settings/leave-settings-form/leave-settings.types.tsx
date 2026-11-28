import type { LeaveSettingsValues } from '@duncit/forms/schemas';
import type { LeaveSettingsRecord } from '../../queries';

export type LeaveSettingsFormValues = LeaveSettingsValues;

export interface LeaveSettingsFormProps {
  settings: LeaveSettingsRecord;
  /** Resolves true once saved. */
  onSubmit: (values: LeaveSettingsFormValues) => Promise<boolean>;
}
