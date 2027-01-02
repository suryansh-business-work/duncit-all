import type { SpecifiedPremisesOutput, SpecifiedPremisesValues } from '@duncit/forms/schemas';

export type { SpecifiedPremisesOutput, SpecifiedPremisesValues };

export interface SpecifiedPremisesFormProps {
  /** What Finance has saved: the form opens on it and re-opens on it after a save. */
  values: SpecifiedPremisesValues;
  busy: boolean;
  errorMessage?: string | null;
  onSubmit: (values: SpecifiedPremisesOutput) => Promise<void> | void;
}
