import type { GstRegistrationOutput, GstRegistrationValues } from '@duncit/forms/schemas';

export type { GstRegistrationOutput, GstRegistrationValues };

export interface GstRegistrationFormProps {
  /** What Finance has saved: the form opens on it and re-opens on it after a save. */
  values: GstRegistrationValues;
  busy: boolean;
  errorMessage?: string | null;
  onSubmit: (values: GstRegistrationOutput) => Promise<void> | void;
}
