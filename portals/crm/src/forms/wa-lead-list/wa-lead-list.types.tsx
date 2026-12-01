import type { WaLeadListValues } from '@duncit/forms/schemas';

export interface WaLeadListFormProps {
  /** The id the dialog's Save button submits through. */
  formId: string;
  defaultValues: WaLeadListValues;
  busy?: boolean;
  onSubmit: (values: WaLeadListValues) => void;
}

export type { WaLeadListValues };
