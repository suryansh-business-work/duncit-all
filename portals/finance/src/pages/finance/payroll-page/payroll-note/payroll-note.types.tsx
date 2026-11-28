import type { ReactNode } from 'react';
import type { HrNoteValues } from '@duncit/forms/schemas';

/** `{ note }`, trimmed; '' when an optional note was left empty. */
export type PayrollNoteValues = HrNoteValues;

export interface PayrollNoteFormProps {
  /** Names the dialog. */
  title: string;
  /** What pressing the confirm button will do, shown above the field. */
  message: ReactNode;
  /** The note field's label. */
  label: string;
  /** Shown under the field until it has an error. */
  hint: string;
  /** Send back needs a note of at least three characters; paying a held salary does not. */
  required: boolean;
  confirmLabel: string;
  confirmColor?: 'primary' | 'warning';
  busy: boolean;
  /** Why the server refused the last attempt, shown above the field. */
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (values: PayrollNoteValues) => Promise<void> | void;
}
