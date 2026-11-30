import type { WaBroadcastValues } from '@duncit/forms/schemas';

export interface WaBroadcastFormProps {
  /** The id the wizard's Next button submits through. */
  formId: string;
  defaultValues: WaBroadcastValues;
  onSubmit: (values: WaBroadcastValues) => void;
}

export type { WaBroadcastValues };
