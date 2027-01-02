import type { GstBusinessOutput, GstBusinessValues } from '@duncit/forms/schemas';

export type { GstBusinessOutput, GstBusinessValues };

export interface BusinessDetailsFormProps {
  /** What Finance has saved: the form opens on it and re-opens on it after a save. */
  values: GstBusinessValues;
  busy: boolean;
  errorMessage?: string | null;
  onSubmit: (values: GstBusinessOutput) => Promise<void> | void;
}
