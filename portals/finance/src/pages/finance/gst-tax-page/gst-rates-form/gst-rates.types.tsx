import type { GstRatesOutput, GstRatesValues } from '@duncit/forms/schemas';

export type { GstRatesOutput, GstRatesValues };

export interface GstRatesFormProps {
  values: GstRatesValues;
  /** Types whose rate is recorded but not yet added to any bill. */
  notApplied: readonly string[];
  busy: boolean;
  errorMessage?: string | null;
  onSubmit: (values: GstRatesOutput) => Promise<void> | void;
}
