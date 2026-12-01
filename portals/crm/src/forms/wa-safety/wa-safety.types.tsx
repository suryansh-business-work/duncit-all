import type { WaSafetyFormValues } from './wa-safety.schema';

export interface WaSafetyFormProps {
  /** The limits saved now. */
  initial: WaSafetyFormValues;
  saving: boolean;
  error?: string | null;
  onSubmit: (values: WaSafetyFormValues) => void;
  onCancel: () => void;
}

/** The form fields that hold a whole number. */
export type WaSafetyNumberField =
  | 'daily_limit'
  | 'hourly_limit'
  | 'new_contacts_daily_limit'
  | 'min_gap_seconds'
  | 'max_gap_seconds'
  | 'cooldown_days'
  | 'max_consecutive_failures';

export type { WaSafetyFormValues };
