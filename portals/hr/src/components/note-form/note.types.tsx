import type { HrNoteValues } from '@duncit/forms/schemas';

export type NoteFormValues = HrNoteValues;

export interface NoteFormProps {
  /** What the note is: "Reason", "Note for Finance", "Why it is declined". */
  label: string;
  hint?: string;
  /** A required note needs at least three characters (declining, holding, sending back, cancelling). */
  required: boolean;
  submitLabel: string;
  /** Prefixes the form, its note box (`-note`) and its buttons (`-submit`, `-cancel`). */
  testId: string;
  /** Gets the trimmed note ('' when an optional one is left empty); resolves true once saved. */
  onSubmit: (note: string) => Promise<boolean>;
  onCancel: () => void;
}
