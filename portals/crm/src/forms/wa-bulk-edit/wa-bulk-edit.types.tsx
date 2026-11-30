import type { RhfSelectOption } from '@duncit/forms';
import type { WaBulkEditValues } from '@duncit/forms/schemas';
import type { WaLeadSuggestions } from '../wa-lead-edit';

export interface WaBulkEditFormProps {
  /** The id the dialog's Apply button submits through. */
  formId: string;
  lists: RhfSelectOption[];
  suggestions: WaLeadSuggestions;
  busy?: boolean;
  onSubmit: (values: WaBulkEditValues) => void;
}

export type { WaBulkEditValues };
