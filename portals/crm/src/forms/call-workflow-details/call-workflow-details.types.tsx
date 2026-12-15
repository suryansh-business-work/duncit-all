import type { CallWorkflowDetailsValues } from '@duncit/forms/schemas';

export interface CallWorkflowDetailsFormProps {
  defaultValues: CallWorkflowDetailsValues;
  /** Problems the server named on a workflow field (name, entry_conditions…), by field. */
  fieldIssues?: Readonly<Record<string, string>>;
  submitting?: boolean;
  /** Runs once the fields are valid; the drawing is checked by the page. */
  onSubmit: (values: CallWorkflowDetailsValues) => void;
}

export type { CallWorkflowDetailsValues };
