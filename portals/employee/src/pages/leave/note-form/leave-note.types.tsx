import type { HrNoteValues } from '@duncit/forms/schemas';

export type LeaveNoteFormValues = HrNoteValues;

export interface LeaveNoteFormProps {
  /** True when declining: a reason of at least three characters is asked for. */
  required: boolean;
  label: string;
  submitLabel: string;
  /** Paints the submit button red — cancelling or declining. */
  destructive?: boolean;
  onCancel: () => void;
  /** The trimmed note, or null when left empty. Resolves true once done. */
  onSubmit: (note: string | null) => Promise<boolean>;
}
